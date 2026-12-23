import { diffArrays } from "diff";
import { z } from "zod";
import type { FixResult, LineChange } from "@signstage/shared";
import { words } from "../text/words";

/** Stage 3 of the context fixer (docs/04 §3). Real (Groq) and test versions exist. */
export interface LlmFixer {
  /** The corrected line, or undefined on any failure. Never throws. */
  fix(input: LlmFixInput): Promise<string | undefined>;
  /** Optional: wake the model before the first real line (cold starts can take seconds). */
  warm?(): void;
  /** When the provider's rate limit lifts (ms since epoch), while calls are paused. */
  pausedUntil?(): number | undefined;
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
const WARM_EVERY_MS = 60_000;
const DAY_MS = 86_400_000;

/** Groq durations such as "8h9m36s", "1.74s" or "247ms", in milliseconds. */
export function parseGroqDuration(value: string | null): number | undefined {
  if (!value) return undefined;
  let ms = 0;
  let matched = false;
  for (const [, n, unit] of value.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) {
    matched = true;
    ms += Number(n) * (unit === "h" ? 3_600_000 : unit === "m" ? 60_000 : unit === "s" ? 1000 : 1);
  }
  return matched ? Math.round(ms) : undefined;
}

/** How long to stop calling after a 429: Retry-After, else the limit that ran out, else a minute. */
export function rateLimitPauseMs(headers: Headers): number {
  const retryAfter = Number(headers.get("retry-after"));
  const fromRequests = headers.get("x-ratelimit-remaining-requests") === "0" ? parseGroqDuration(headers.get("x-ratelimit-reset-requests")) : undefined;
  const ms = (retryAfter > 0 ? retryAfter * 1000 : undefined) ?? fromRequests ?? parseGroqDuration(headers.get("x-ratelimit-reset-tokens")) ?? 60_000;
  return Math.min(Math.max(ms, 1000), DAY_MS);
}

/**
 * Per-model request settings. Reasoning models think before answering, which costs time
 * on every line: Qwen 3 can switch it off, gpt-oss can only keep it low.
 */
export function groqOptions(model: string): Record<string, string> {
  if (/qwen3/i.test(model)) return { reasoning_effort: "none" };
  if (/gpt-oss/i.test(model)) return { reasoning_effort: "low" };
  return {};
}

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

  private warmedAt = 0;
  private pausedUntilMs = 0;

  pausedUntil(): number | undefined {
    return this.pausedUntilMs > Date.now() ? this.pausedUntilMs : undefined;
  }

  warm(): void {
    if (Date.now() - this.warmedAt < WARM_EVERY_MS) return;
    this.warmedAt = Date.now();
    void this.fix({ text: "Hello everyone.", glossary: [], slideText: "", previousLines: [] }, 10_000);
  }

  async fix(input: LlmFixInput, timeoutMs = this.timeoutMs): Promise<string | undefined> {
    if (this.pausedUntil()) return undefined; // rate-limited: don't spend time on a call that will fail
    try {
      const res = await fetch(this.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          max_tokens: 400,
          ...groqOptions(this.model),
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: promptFor(input) },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 429) this.pausedUntilMs = Date.now() + rateLimitPauseMs(res.headers);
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

const tokens = (s: string) => s.split(/\s+/).filter(Boolean);

/**
 * Changes between two versions of a line, by whole words with their punctuation, so
 * "streams" → "streams." and "check in" → "check-in" read naturally on screen.
 */
export function llmChanges(before: string, after: string): LineChange[] {
  const changes: LineChange[] = [];
  let removed: string[] = [];
  let added: string[] = [];
  const flush = () => {
    if (added.length) changes.push({ from: removed.join(" "), to: added.join(" "), reason: "llm" });
    removed = [];
    added = [];
  };
  for (const part of diffArrays(tokens(before), tokens(after))) {
    if (part.removed) removed.push(...part.value);
    else if (part.added) added.push(...part.value);
    else flush();
  }
  flush();
  return changes;
}

/**
 * Combines the earlier fixes with the AI's, in the order they appear in the final line
 * (the screen highlights them in that order). An AI edit to a word stage 2 already fixed
 * becomes one change that still says what IRIS heard: "cafka" → "Kafka.".
 */
export function mergeChanges(text: string, stage2: LineChange[], llm: LineChange[]): LineChange[] {
  const earlier = [...stage2];
  const merged = llm.map((change) => {
    const words = tokens(change.from);
    const i = earlier.findIndex((e) => e.to && tokens(e.to).every((w) => words.includes(w)));
    if (i < 0) return change;
    const [fixed] = earlier.splice(i, 1);
    return { from: change.from.replace(fixed!.to, fixed!.from), to: change.to, reason: fixed!.reason };
  });
  const placed: { change: LineChange; at: number }[] = [];
  const used: { start: number; end: number }[] = [];
  for (const change of [...earlier, ...merged]) {
    let at = text.indexOf(change.to);
    while (at >= 0 && used.some((u) => at < u.end && at + change.to.length > u.start)) at = text.indexOf(change.to, at + 1);
    if (at < 0) continue; // no longer in the line (the AI rewrote it): nothing to highlight
    used.push({ start: at, end: at + change.to.length });
    placed.push({ change, at });
  }
  return placed.sort((x, y) => x.at - y.at).map((p) => p.change);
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
  return { text: output, changes: mergeChanges(output, stage2.changes, llmChanges(stage2.text, output)), llm: "changed" };
}
