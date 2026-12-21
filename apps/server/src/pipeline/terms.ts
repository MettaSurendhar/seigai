import type { Slide } from "@signstage/shared";
import { hasCapital, isCommonWord, WORD_PATTERN } from "../text/words";

/**
 * Names, acronyms and technical words in slide text: words with a capital letter
 * that are not common English ("Kafka", "PostgreSQL", "AWS"), and runs of two of
 * them ("Apache Kafka").
 */
export function extractTerms(text: string): string[] {
  const terms: string[] = [];
  for (const line of text.split(/\n+/)) {
    let previous: { word: string; end: number } | undefined;
    for (const match of line.matchAll(WORD_PATTERN)) {
      const word = match[0];
      const isTerm = word.length >= 2 && hasCapital(word) && !isCommonWord(word) && !/^\d/.test(word);
      if (!isTerm) {
        previous = undefined;
        continue;
      }
      terms.push(word);
      // Two terms with only spaces between them also form one: "Apache Kafka".
      if (previous && /^ +$/.test(line.slice(previous.end, match.index))) {
        terms.push(`${previous.word} ${word}`);
      }
      previous = { word, end: match.index + word.length };
    }
  }
  return terms;
}

/** Glossary suggestions from slides: most frequent first, minus terms already there. */
export function suggestGlossary(slides: Slide[], glossary: string[], limit = 30): string[] {
  const have = new Set(glossary.map((g) => g.toLowerCase()));
  const counts = new Map<string, { term: string; count: number }>();
  for (const slide of slides) {
    for (const term of extractTerms(slide.text)) {
      const key = term.toLowerCase();
      if (have.has(key)) continue;
      const entry = counts.get(key) ?? { term, count: 0 };
      entry.count++;
      counts.set(key, entry);
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
    .slice(0, limit)
    .map((e) => e.term);
}
