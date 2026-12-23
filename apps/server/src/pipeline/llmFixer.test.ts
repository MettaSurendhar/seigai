import { afterEach, describe, expect, it, vi } from "vitest";
import { GroqLlmFixer, groqOptions, parseGroqDuration, rateLimitPauseMs, guardLlmOutput, llmChanges, llmStage, mergeChanges, promptFor, type LlmFixer } from "./llmFixer";

const stage2 = { text: "we use kafka to stream check-in events", changes: [] };
const input = { glossary: ["Kafka"], slideText: "Kafka streams every check-in event", previousLines: [] };
const fake = (reply: string | undefined, delayMs = 0): LlmFixer => ({
  fix: () => new Promise((resolve) => setTimeout(() => resolve(reply), delayMs)),
});

describe("guardLlmOutput", () => {
  const allowed = "Kafka streams every check-in event";
  it("accepts casing and punctuation fixes", () => {
    expect(guardLlmOutput("we use kafka", "We use Kafka.", allowed)).toBeUndefined();
  });
  it.each([
    ["we use kafka for streams today", "we use Kafka", "length changed by more than 30%"],
    ["wait time fell to five", "wait time fell to 5", "new number"],
    ["wait time fell to five", "wait time fell to six", "new number"],
    ["the queue was long", "the patient queue was very long indeed sadly", "length changed by more than 30%"],
    ["we built a very nice tool here", "we built a big new cool fun tool", "more than 3 new words"],
    ["hello", "", "empty"],
  ])("rejects %s → %s", (from, to, reason) => {
    expect(guardLlmOutput(from, to, allowed)).toBe(reason);
  });
  it("allows numbers and words that are on the slide", () => {
    expect(guardLlmOutput("wait fell to five", "Wait fell to 5", "from 40 to 5")).toBeUndefined();
  });
});

describe("llmStage", () => {
  it("applies a safe fix and lists the changed words", async () => {
    const result = await llmStage(stage2, input, fake("We use Kafka to stream check-in events."), 700);
    expect(result.llm).toBe("changed");
    expect(result.text).toBe("We use Kafka to stream check-in events.");
    expect(result.changes.every((c) => c.reason === "llm")).toBe(true);
  });

  it("keeps stage 2 when the LLM fails, is too slow, or breaks a guard", async () => {
    expect((await llmStage(stage2, input, fake(undefined), 700)).llm).toBe("failed");
    expect((await llmStage(stage2, input, fake("We use Kafka.", 200), 50)).llm).toBe("failed");
    const rejected = await llmStage(stage2, input, fake("we use kafka to stream 40 check-in events"), 700);
    expect(rejected).toMatchObject({ llm: "rejected", text: stage2.text });
    expect((await llmStage(stage2, input, fake(stage2.text), 700)).llm).toBe("unchanged");
  });
});

describe("llmChanges", () => {
  it("pairs replaced words, keeping punctuation with its word", () => {
    expect(llmChanges("we use cafka", "We use Kafka")).toEqual([
      { from: "we", to: "We", reason: "llm" },
      { from: "cafka", to: "Kafka", reason: "llm" },
    ]);
    expect(llmChanges("store all check in events", "stores all check-in events.")).toEqual([
      { from: "store", to: "stores", reason: "llm" },
      { from: "check in events", to: "check-in events.", reason: "llm" },
    ]);
  });
});

describe("mergeChanges", () => {
  it("orders changes as they appear in the line", () => {
    const text = "We use Kafka and Grafana.";
    const stage2 = [{ from: "cafka", to: "Kafka", reason: "dictionary" as const }, { from: "grafona", to: "Grafana", reason: "glossary" as const }];
    const ai = llmChanges("we use Kafka and Grafana", text);
    expect(mergeChanges(text, stage2, ai)).toEqual([
      { from: "we", to: "We", reason: "llm" },
      { from: "cafka", to: "Kafka", reason: "dictionary" },
      { from: "grafona", to: "Grafana.", reason: "glossary" },
    ]);
  });

  it("drops an earlier fix the AI rewrote away", () => {
    expect(mergeChanges("Data flows on.", [{ from: "cafka", to: "Kafka", reason: "dictionary" }], [])).toEqual([]);
  });
});

describe("fixLine with the AI stage", async () => {
  const { fixLine } = await import("./fixLine");
  const { samplePresentation } = await import("../store/testing");
  it("runs the dictionary first, then the AI on its output", async () => {
    let seen = "";
    const fixer: LlmFixer = { fix: async ({ text }) => ((seen = text), `${text.charAt(0).toUpperCase()}${text.slice(1)}.`) };
    const result = await fixLine("we use cafka", samplePresentation(), 0, { fixer, timeoutMs: 700 });
    expect(seen).toBe("we use Kafka");
    expect(result.text).toBe("We use Kafka.");
    // "We" first (AI), then "cafka" → "Kafka." as one change that keeps what IRIS heard.
    expect(result.changes).toEqual([
      { from: "we", to: "We", reason: "llm" },
      { from: "cafka", to: "Kafka.", reason: "dictionary" },
    ]);
  });
});

describe("GroqLlmFixer", () => {
  const input = { text: "we use cafka for streams", glossary: ["Kafka"], slideText: "Apache Kafka", previousLines: [] };
  const reply = (content: string | null, finish = "stop", status = 200) =>
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => Response.json({ choices: [{ finish_reason: finish, message: { content } }] }, { status })));
  afterEach(() => vi.unstubAllGlobals());

  it("sends a JSON-mode request with the key, the model and the context", async () => {
    reply(JSON.stringify({ text: "We use Kafka for streams.", changed: true }));
    await expect(new GroqLlmFixer("gsk_test", "some-model", 700).fix(input)).resolves.toBe("We use Kafka for streams.");
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer gsk_test");
    const body = JSON.parse(String(init?.body)) as { model: string; temperature: number; response_format: unknown; messages: { content: string }[] };
    expect(body).toMatchObject({ model: "some-model", temperature: 0, response_format: { type: "json_object" } });
    expect(body.messages[1]!.content).toBe(promptFor(input));
  });

  it("turns reasoning off for Qwen 3 and low for gpt-oss", async () => {
    expect(groqOptions("qwen/qwen3.8-27b")).toEqual({ reasoning_effort: "none" });
    expect(groqOptions("openai/gpt-oss-20b")).toEqual({ reasoning_effort: "low" });
    expect(groqOptions("some-other-model")).toEqual({});
    reply(JSON.stringify({ text: "x", changed: false }));
    await new GroqLlmFixer("k", "qwen/qwen3.8-27b", 700).fix(input);
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]![1]?.body))).toMatchObject({ reasoning_effort: "none" });
  });

  it("warms the model at most once a minute", () => {
    reply(JSON.stringify({ text: "Hello everyone.", changed: false }));
    const fixer = new GroqLlmFixer("k", "m", 700);
    fixer.warm();
    fixer.warm();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("keeps the line when the model says nothing changed", async () => {
    reply(JSON.stringify({ text: "something else", changed: false }));
    await expect(new GroqLlmFixer("k", "m", 700).fix(input)).resolves.toBe(input.text);
  });

  it.each([
    ["an HTTP error", () => reply(null, "stop", 429)],
    ["a cut-off reply", () => reply('{"text": "We use', "length")],
    ["text that is not JSON", () => reply("Sure! Here you go")],
    ["JSON of the wrong shape", () => reply(JSON.stringify({ fixed: "x" }))],
    ["a network failure", () => vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))))],
  ])("returns undefined on %s", async (_name, setup) => {
    setup();
    await expect(new GroqLlmFixer("k", "m", 700).fix(input)).resolves.toBeUndefined();
  });

  it("gives up after the timeout", async () => {
    vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))));
    const started = Date.now();
    await expect(new GroqLlmFixer("k", "m", 50).fix(input)).resolves.toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("Groq rate limits", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads Groq durations", () => {
    expect(parseGroqDuration("8h9m36s")).toBe(29_376_000);
    expect(parseGroqDuration("1.74s")).toBe(1740);
    expect(parseGroqDuration("247ms")).toBe(247);
    expect(parseGroqDuration(null)).toBeUndefined();
  });

  it("pauses until the limit that ran out lifts", () => {
    expect(rateLimitPauseMs(new Headers({ "retry-after": "30" }))).toBe(30_000);
    expect(rateLimitPauseMs(new Headers({ "x-ratelimit-remaining-requests": "0", "x-ratelimit-reset-requests": "2h" }))).toBe(7_200_000);
    expect(rateLimitPauseMs(new Headers({ "x-ratelimit-remaining-requests": "5", "x-ratelimit-reset-tokens": "2.5s" }))).toBe(2500);
    expect(rateLimitPauseMs(new Headers())).toBe(60_000);
  });

  it("stops calling Groq after a 429 until the pause ends", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => Response.json({ error: { message: "rate limit" } }, { status: 429, headers: { "retry-after": "60" } })));
    const fixer = new GroqLlmFixer("k", "m", 700);
    const input = { text: "we use cafka", glossary: [], slideText: "", previousLines: [] };
    await expect(fixer.fix(input)).resolves.toBeUndefined();
    expect(fixer.pausedUntil()).toBeGreaterThan(Date.now() + 50_000);
    await expect(fixer.fix(input)).resolves.toBeUndefined();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });
});

describe("needsAi", async () => {
  const { needsAi } = await import("./fixLine");
  const { samplePresentation } = await import("../store/testing");
  const p = { ...samplePresentation(), glossary: ["Kafka", "Grafana"] };
  it("skips clean lines whose unusual words are the talk's own terms", () => {
    expect(needsAi("Today we use Kafka and Grafana.", p)).toBe(false);
    expect(needsAi("Thank you all for coming today!", p)).toBe(false);
  });
  it("calls the AI for missing capitals or punctuation, or an unknown unusual word", () => {
    expect(needsAi("we use Kafka.", p)).toBe(true);
    expect(needsAi("We use Kafka", p)).toBe(true);
    expect(needsAi("We send it to Zookeper.", p)).toBe(true);
  });
});
