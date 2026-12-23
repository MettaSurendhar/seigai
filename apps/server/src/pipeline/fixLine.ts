import type { FixResult, Presentation } from "@signstage/shared";
import { logger } from "../logger";
import { fixText } from "./contextFixer";
import { isCommonWord, words } from "../text/words";
import { llmStage, type LlmFixer } from "./llmFixer";
import { extractTerms } from "./terms";

export type LlmOptions = { fixer: LlmFixer; timeoutMs: number };

/**
 * Whether a line is worth an AI call. A line that already starts with a capital, ends with
 * punctuation and has no unusual word outside the talk's terms is spoken as it is: the free
 * AI quota is small, so it is kept for lines that need it.
 */
export function needsAi(text: string, presentation: Presentation): boolean {
  const line = text.trim();
  if (!/^[\p{Lu}\p{N}"'“(]/u.test(line)) return true;
  if (!/[.?!…]["'”)]?$/.test(line)) return true;
  const known = new Set(
    [...presentation.glossary, ...presentation.dictionary.map((d) => d.meant), ...presentation.slides.flatMap((s) => extractTerms(s.text))]
      .flatMap((t) => words(t))
      .map((w) => w.toLowerCase()),
  );
  return words(line).some((w) => w.length >= 3 && !isCommonWord(w) && !known.has(w.toLowerCase()));
}

/** All context-fixer stages: dictionary, glossary, then the optional guarded LLM. */
export async function fixLine(
  rawText: string,
  presentation: Presentation,
  slideIndex: number,
  llm?: LlmOptions,
  previousLines: string[] = [],
): Promise<FixResult> {
  const stage2 = fixText(rawText, { ...presentation, slideIndex });
  if (!llm || !needsAi(stage2.text, presentation)) return stage2;
  const slideText = presentation.slides
    .filter((s) => Math.abs(s.index - slideIndex) <= 1)
    .map((s) => s.text)
    .join("\n");
  const { llm: outcome, ...result } = await llmStage(
    stage2,
    { glossary: presentation.glossary, slideText, previousLines: previousLines.slice(-2) },
    llm.fixer,
    llm.timeoutMs,
  );
  if (outcome === "rejected") logger.info("AI fix rejected by a guard; kept the dictionary/glossary text");
  return result;
}
