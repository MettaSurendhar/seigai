import type { FixResult, Presentation } from "@signstage/shared";
import { logger } from "../logger";
import { fixText } from "./contextFixer";
import { llmStage, type LlmFixer } from "./llmFixer";

export type LlmOptions = { fixer: LlmFixer; timeoutMs: number };

/** All context-fixer stages: dictionary, glossary, then the optional guarded LLM. */
export async function fixLine(
  rawText: string,
  presentation: Presentation,
  slideIndex: number,
  llm?: LlmOptions,
  previousLines: string[] = [],
): Promise<FixResult> {
  const stage2 = fixText(rawText, { ...presentation, slideIndex });
  if (!llm) return stage2;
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
