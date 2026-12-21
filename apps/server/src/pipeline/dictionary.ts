import { diffWords } from "diff";
import type { DictionaryEntry } from "@signstage/shared";
import { hasCapital, isCommonWord, isFunctionWord, normalizePhrase, trimPunctuation, words } from "../text/words";

const MAX_WORDS = 4;

/** Replaced spans in a correction: what IRIS said → what the presenter meant. */
export function replacedSpans(rawText: string, correctedText: string): { heard: string; meant: string }[] {
  const spans: { heard: string; meant: string }[] = [];
  let removed = "";
  let added = "";
  const flush = () => {
    if (removed.trim() && added.trim()) spans.push({ heard: removed.trim(), meant: added.trim() });
    removed = added = "";
  };
  for (const part of diffWords(rawText, correctedText)) {
    if (part.removed) removed += part.value;
    else if (part.added) added += part.value;
    else if (/^\s+$/.test(part.value) && (removed || added)) {
      // Keep "post gres" together when only a space separates the changed words.
      removed += part.value;
      added += part.value;
    } else flush();
  }
  flush();
  return spans;
}

/** Names and rare words are trusted after one correction; ordinary words need two. */
const isDistinctive = (meant: string) => hasCapital(meant) || words(meant).some((w) => !isCommonWord(w));

export type LearnResult = { dictionary: DictionaryEntry[]; learned: DictionaryEntry[] };

/**
 * Learns rules from one corrected take (docs/04 §4). Ignores casing and punctuation
 * edits, long rewrites, and swaps of small words like "the" → "a".
 */
export function learnFromCorrection(
  rawText: string,
  correctedText: string,
  dictionary: DictionaryEntry[],
  newId: () => string,
): LearnResult {
  const next = dictionary.map((e) => ({ ...e }));
  const learned = new Map<string, DictionaryEntry>();
  for (const span of replacedSpans(rawText, correctedText)) {
    const heard = normalizePhrase(span.heard);
    const meant = trimPunctuation(span.meant);
    const heardWords = words(heard);
    const meantWords = words(meant);
    if (!heard || !meant || heard === meant.toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, "").trim()) continue;
    if (normalizePhrase(meant) === heard) continue;
    if (heardWords.length > MAX_WORDS || meantWords.length > MAX_WORDS) continue;
    if (heardWords.every(isFunctionWord) || meantWords.every(isFunctionWord)) continue;

    let entry = next.find((e) => normalizePhrase(e.heard) === heard);
    if (!entry) {
      entry = { id: newId(), heard, meant, source: "rehearsal", hits: 0, enabled: false };
      next.push(entry);
    } else if (entry.meant !== meant) {
      entry.meant = meant;
      entry.hits = 0;
    }
    entry.hits += 1;
    entry.enabled = entry.enabled || entry.hits >= (isDistinctive(meant) ? 1 : 2);
    learned.set(entry.id, entry);
  }
  return { dictionary: next, learned: [...learned.values()] };
}
