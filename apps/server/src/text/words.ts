import tier10 from "wordlist-english/english-words-10.json";
import tier20 from "wordlist-english/english-words-20.json";
import tier35 from "wordlist-english/english-words-35.json";
import us10 from "wordlist-english/american-words-10.json";
import us20 from "wordlist-english/american-words-20.json";
import us35 from "wordlist-english/american-words-35.json";

/**
 * About 39,000 common English words (SCOWL sizes 10–35). Names such as Kafka or
 * Grafana are not in it, so the fixer only looks at unusual words.
 */
/** Everyday slide words the lists miss, so they are not suggested as names or terms. */
const SLIDE_WORDS = ["demo", "demos", "intro", "outro", "faq", "faqs", "takeaway", "takeaways", "roadmap", "agenda", "recap"];
const COMMON = new Set<string>([...tier10, ...tier20, ...tier35, ...us10, ...us20, ...us35, ...SLIDE_WORDS].map((w) => w.toLowerCase()));

/** "real-time" counts as common when each part is. */
export const isCommonWord = (word: string): boolean => {
  const lower = word.toLowerCase();
  if (COMMON.has(lower)) return true;
  const parts = lower.split(/['’-]/);
  return parts.length > 1 && parts.every((p) => p === "" || COMMON.has(p) || p === "s");
};

/** Small words a correction must never turn into a rule. */
const FUNCTION_WORDS = new Set(
  (
    "a an the to of in on at by for from with and or but nor so if as is are was were be been " +
    "am do does did have has had it its this that these those i you he she we they me him her " +
    "us them my your his our their not no yes up out off over into than then there here what " +
    "which who whom whose when where why how all any some can will would shall should may might must"
  ).split(" "),
);

export const isFunctionWord = (word: string): boolean => FUNCTION_WORDS.has(word.toLowerCase());

/** Letters, digits and inner apostrophes or hyphens. */
export const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

export const words = (text: string): string[] => text.match(WORD_PATTERN) ?? [];

/** Lower case, punctuation removed, single spaces. */
export const normalizePhrase = (text: string): string => words(text).join(" ").toLowerCase();

/** Removes punctuation at either end: "Kafka." → "Kafka". */
export const trimPunctuation = (text: string): string =>
  text.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

export const hasCapital = (text: string): boolean => /\p{Lu}/u.test(text);
