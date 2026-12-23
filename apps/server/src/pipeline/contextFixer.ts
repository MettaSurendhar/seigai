import type { DictionaryEntry, FixResult, LineChange, Slide } from "@signstage/shared";
import { isCommonWord, isFunctionWord, normalizePhrase, words } from "../text/words";
import { jaroWinkler, similarLength } from "./similarity";
import { extractTerms } from "./terms";

export type FixContext = {
  dictionary: DictionaryEntry[];
  glossary: string[];
  slides: Slide[];
  slideIndex: number;
};

export type FixOptions = {
  /** Minimum Jaro-Winkler similarity for a glossary match (docs/04: 0.88). */
  threshold?: number;
};

type Replacement = { start: number; end: number; to: string; reason: LineChange["reason"] };

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const overlaps = (a: { start: number; end: number }, list: { start: number; end: number }[]) =>
  list.some((b) => a.start < b.end && b.start < a.end);
const atSentenceStart = (text: string, index: number) => /(^|[.!?]\s+)$/.test(text.slice(0, index));

function apply(text: string, replacements: Replacement[]): FixResult {
  const sorted = [...replacements].sort((a, b) => a.start - b.start);
  let out = "";
  let cursor = 0;
  const changes: LineChange[] = [];
  for (const r of sorted) {
    const from = text.slice(r.start, r.end);
    out += text.slice(cursor, r.start) + r.to;
    cursor = r.end;
    if (from !== r.to) changes.push({ from, to: r.to, reason: r.reason });
  }
  return { text: out + text.slice(cursor), changes };
}

/** Stage 1: rules learned in rehearsal, longest phrase first, whole words only. */
function dictionaryStage(text: string, dictionary: DictionaryEntry[]): Replacement[] {
  const entries = dictionary
    .filter((e) => e.enabled && normalizePhrase(e.heard))
    .sort((a, b) => words(b.heard).length - words(a.heard).length || b.heard.length - a.heard.length);
  const found: Replacement[] = [];
  for (const entry of entries) {
    const pattern = words(normalizePhrase(entry.heard)).map(escapeRegExp).join("[\\s-]+");
    const regex = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "giu");
    for (const match of text.matchAll(regex)) {
      const range = { start: match.index, end: match.index + match[0].length };
      if (overlaps(range, found)) continue;
      let to = entry.meant;
      if (atSentenceStart(text, range.start)) to = to.charAt(0).toUpperCase() + to.slice(1);
      found.push({ ...range, to, reason: "dictionary" });
    }
  }
  return found;
}

type Candidate = { term: string; key: string; weight: number };

/** Glossary terms, then terms from the current slide ±1, then the rest of the deck. */
function candidates({ glossary, slides, slideIndex }: FixContext): Candidate[] {
  const byKey = new Map<string, Candidate>();
  const add = (term: string, weight: number) => {
    const key = term.toLowerCase().replace(/\s+/g, " ");
    const existing = byKey.get(key);
    if (!existing || existing.weight < weight) byKey.set(key, { term, key, weight });
  };
  for (const slide of slides) {
    const near = Math.abs(slide.index - slideIndex) <= 1;
    for (const term of extractTerms(slide.text)) add(term, near ? 2 : 1);
  }
  for (const term of glossary) add(term.trim(), 3);
  return [...byKey.values()];
}

function bestMatch(phrase: string, list: Candidate[], threshold: number): Candidate | undefined {
  const key = phrase.toLowerCase();
  const joined = key.replace(/ /g, "");
  // Two words merged into one term must be very close in length.
  const maxDifference = key.includes(" ") ? 0.25 : 0.4;
  let best: { candidate: Candidate; score: number } | undefined;
  for (const candidate of list) {
    const compact = candidate.key.replace(/ /g, "");
    if (!similarLength(joined, compact, maxDifference)) continue;
    const score = Math.max(jaroWinkler(key, candidate.key), jaroWinkler(joined, compact));
    if (score < threshold) continue;
    if (!best || score > best.score || (score === best.score && candidate.weight > best.candidate.weight)) {
      best = { candidate, score };
    }
  }
  return best?.candidate;
}

/** Stage 2: unusual words close to a glossary or slide term, and fingerspelled letters. */
function glossaryStage(text: string, context: FixContext, taken: Replacement[], threshold: number): Replacement[] {
  const list = candidates(context);
  if (list.length === 0) return [];
  const found: Replacement[] = [];
  const free = (range: { start: number; end: number }) => !overlaps(range, taken) && !overlaps(range, found);
  const consider = (start: number, end: number, phrase: string) => {
    const range = { start, end };
    if (!free(range)) return false;
    const match = bestMatch(phrase, list, threshold);
    if (!match || match.term === text.slice(start, end)) return false;
    found.push({ ...range, to: match.term, reason: "glossary" });
    return true;
  };

  // Fingerspelling: "K-A-F-K-A" or "k a f k a".
  for (const m of text.matchAll(/(?<![\p{L}\p{N}])\p{L}(?:[ -]\p{L}){2,}(?![\p{L}\p{N}])/gu)) {
    consider(m.index, m.index + m[0].length, m[0].replace(/[ -]/g, ""));
  }

  const tokens = [...text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)].map((m) => ({
    word: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }));
  for (let i = 0; i < tokens.length; i++) {
    const one = tokens[i]!;
    const two = tokens[i + 1];
    if (one.word.length >= 3 && !isCommonWord(one.word) && consider(one.start, one.end, one.word)) continue;
    // Two words written apart: "post gres" → PostgreSQL, "graph anna" → Grafana.
    // Never swallow a small word ("to grafana"), and let a word that matches on its own win.
    const pairable = two && !isFunctionWord(one.word) && !(two.word.length >= 3 && !isCommonWord(two.word) && bestMatch(two.word, list, threshold));
    if (two && pairable && /^ +$/.test(text.slice(one.end, two.start))) {
      const joined = `${one.word} ${two.word}`;
      const unusual = !isCommonWord(one.word) || !isCommonWord(two.word);
      if (unusual && !isCommonWord(joined.replace(" ", "")) && consider(one.start, two.end, joined)) i++;
    }
  }
  return found;
}

/**
 * Fixes names and terms in IRIS output using the presenter's dictionary, glossary
 * and slides. It never adds or removes words of its own; every change is listed.
 */
export function fixText(rawText: string, context: FixContext, options: FixOptions = {}): FixResult {
  const threshold = options.threshold ?? 0.88;
  const stage1 = dictionaryStage(rawText, context.dictionary);
  const stage2 = glossaryStage(rawText, context, stage1, threshold);
  return apply(rawText, [...stage1, ...stage2]);
}
