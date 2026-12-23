import { diffWords } from "diff";
import { z } from "zod";
import type { FixResult, LineChange } from "@signstage/shared";
import { words } from "../text/words";

/** Stage 3 of the context fixer (docs/04 §3). Real (Groq) and test versions exist. */
export interface LlmFixer {
  /** The corrected line, or undefined on any failure. Never throws. */
  fix(input: LlmFixInput): Promise<string | undefined>;
}

export type LlmFixInput = {
  text: string;
  glossary: string[];
  slideText: string;
  previousLines: string[];
};

const SYSTEM = `You correct machine translations of American Sign Language into English for a live talk.
Fix ONLY: spelling of names and technical terms (use the glossary and slide text), casing, punctuation, and obvious word-order errors.
Never add facts, words of your own, numbers, or sentences. Never remove meaning.
If the text is already fine or you are unsure, return it unchanged.
Reply with JSON only: {"text": string, "changed": boolean}.`;

const replySchema = z.object({ text: z.string(), changed: z.boolean() });
const completionSchema = z.object({
  choices: z.array(z.object({ finish_reason: z.string().nullable().optional(), message: z.object({ content: z.string().nullable() }) })).min(1),
});

export const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

/** The user message: glossary, nearby slide text, the last lines, then the line to fix. */
export function promptFor({ text, glossary, slideText, previousLines }: LlmFixInput): string {
  return [
    `Glossary: ${glossary.join(", ") || "(none)"}`,
    `Current slide text:\n${slideText.slice(0, 1000) || "(none)"}`,
    `Previous lines:\n${previousLines.join("\n") || "(none)"}`,
    `Line to fix:\n${text}`,
  ].join("\n\n");
}

/**
 * Groq (OpenAI-compatible chat completions), JSON mode, temperature 0. Fast models keep
 * the voice moving; any error, timeout or odd reply returns undefined and stage 2 is used.
 */
export class GroqLlmFixer implements LlmFixer {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number,
    private readonly url = GROQ_URL,
  ) {}

  async fix(input: LlmFixInput): Promise<string | undefined> {
    try {
      const res = await fetch(this.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          max_tokens: 400,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: promptFor(input) },
          ],
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) return undefined;
      const choice = completionSchema.parse(await res.json()).choices[0]!;
      if (choice.finish_reason && choice.finish_reason !== "stop") return undefined;
      const reply = replySchema.parse(JSON.parse(choice.message.content ?? ""));
      return reply.changed ? reply.text : input.text;
    } catch {
      return undefined; // timeout, network, rate limit, bad output: keep stage 2
    }
  }
}

const numbersIn = (s: string) => s.match(/\d+(?:[.,]\d+)*/g) ?? [];
const NUMBER_WORDS = new Set("zero one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion percent".split(" "));

/** Why the LLM output must be rejected, or undefined when it passes every guard. */
export function guardLlmOutput(input: string, output: string, allowedText: string): string | undefined {
  if (!output.trim()) return "empty";
  if (Math.abs(output.length - input.length) > 0.3 * input.length) return "length changed by more than 30%";
  const known = new Set([...numbersIn(input), ...numbersIn(allowedText)]);
  if (numbersIn(output).some((n) => !known.has(n))) return "new number";
  const inputWords = new Set(words(input).map((w) => w.toLowerCase()));
  const allowed = new Set(words(allowedText).map((w) => w.toLowerCase()));
  const added = words(output).map((w) => w.toLowerCase()).filter((w) => !inputWords.has(w) && !allowed.has(w));
  if (added.some((w) => NUMBER_WORDS.has(w))) return "new number";
  if (added.length > 3) return "more than 3 new words";
  return undefined;
}

/** Word-level changes between two versions of a line, for the strip highlight. */
export function llmChanges(before: string, after: string): LineChange[] {
  const changes: LineChange[] = [];
  let removed = "";
  let added = "";
  const flush = () => {
    if (added.trim()) changes.push({ from: removed.trim(), to: added.trim(), reason: "llm" });
    removed = added = "";
  };
  for (const part of diffWords(before, after)) {
    if (part.removed) removed += part.value;
    else if (part.added) added += part.value;
    else flush();
  }
  flush();
  return changes;
}

/** Runs stage 3 after stages 1–2; on any failure or guard hit, keeps the stage-2 result. */
export async function llmStage(
  stage2: FixResult,
  input: Omit<LlmFixInput, "text">,
  llm: LlmFixer,
  timeoutMs: number,
): Promise<FixResult & { llm: "changed" | "unchanged" | "rejected" | "failed" }> {
  const timeout = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), timeoutMs + 50));
  const output = await Promise.race([llm.fix({ ...input, text: stage2.text }), timeout]);
  if (output === undefined) return { ...stage2, llm: "failed" };
  if (output === stage2.text) return { ...stage2, llm: "unchanged" };
  const allowedText = [input.glossary.join(" "), input.slideText].join(" ");
  if (guardLlmOutput(stage2.text, output, allowedText)) return { ...stage2, llm: "rejected" };
  return { text: output, changes: [...stage2.changes, ...llmChanges(stage2.text, output)], llm: "changed" };
}
