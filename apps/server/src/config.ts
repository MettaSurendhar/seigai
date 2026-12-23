import { z } from "zod";

const flag = (fallback: boolean) =>
  z
    .enum(["true", "false"])
    .default(fallback ? "true" : "false")
    .transform((value) => value === "true");
const int = (fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  z.coerce.number().int().min(min).max(max).default(fallback);

const DEFAULT_PASSCODES = ["change-me", "change-me-too"];

const envSchema = z
  .object({
    PORT: int(8787, 1, 65535),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PUBLIC_BASE_URL: z.url().default("http://localhost:5173"),
    MOCK_SIGN_SPEAK: flag(true),
    /** Where talks are saved. On Render, a persistent disk's mount path (e.g. /var/data). */
    DATA_DIR: z.string().optional(),
    /** Optional team passcode: full access to team talks. Leave empty for open use. */
    PRESENTER_PASSCODE: z.string().optional(),
    ADMIN_PASSCODE: z.string().default("change-me-too"),
    SIGN_SPEAK_API_KEY: z.string().optional(),
    SIGN_SPEAK_BASE_URL: z.url().default("https://api.sign-speak.com/v1"),
    SIGN_SPEAK_LIVE_MODEL: z.string().default("iris.5.glance"),
    SIGN_SPEAK_INTERIM_MODEL: z.string().default("iris.5.glimpse"),
    SIGN_SPEAK_TTS_MODEL: z.string().default("tts.1"),
    SIGN_SPEAK_ASR_MODEL: z.string().default("asr.1"),
    SIGN_SPEAK_TRY_PREVIEW: flag(true),
    MAX_SESSION_SECONDS: int(600, 1),
    IDLE_HANGUP_SECONDS: int(60, 1),
    QUOTA_RESERVE_SECONDS: int(1800),
    DEFAULT_SEND_DELAY_MS: int(1000, 0, 3000),
    /** Anonymous devices (no passcode): limits that protect the Sign-Speak minutes. */
    VISITOR_SESSION_SECONDS: int(180, 30, 3600),
    VISITOR_SESSIONS_PER_DAY: int(5, 0),
    VISITOR_QUESTIONS_PER_DAY: int(10, 0),
    VISITOR_PREVIEWS_PER_DAY: int(20, 0),
    ALL_VISITORS_SESSIONS_PER_DAY: int(60, 0),
    CONTEXT_LLM_ENABLED: flag(false),
    GROQ_API_KEY: z.string().optional(),
    /** Postgres connection string (Neon, Supabase…). When set, talks and usage live there instead of DATA_DIR. */
    DATABASE_URL: z.string().optional(),
    CONTEXT_LLM_MODEL: z.string().default("qwen/qwen3.8-27b"),
    CONTEXT_LLM_TIMEOUT_MS: int(700, 1),
    TTS_PROVIDER: z.enum(["signspeak", "elevenlabs", "gemini"]).default("signspeak"),
    ELEVENLABS_API_KEY: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    SPEECHMATICS_API_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const fail = (name: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [name], message });

    if (!env.MOCK_SIGN_SPEAK) {
      const key = env.SIGN_SPEAK_API_KEY;
      if (!key || key === "s8k_sk_xxx") {
        fail("SIGN_SPEAK_API_KEY", "is required when MOCK_SIGN_SPEAK=false");
      }
    }
    if (env.CONTEXT_LLM_ENABLED && !env.GROQ_API_KEY) {
      fail("GROQ_API_KEY", "is required when CONTEXT_LLM_ENABLED=true");
    }
    if (env.NODE_ENV === "production") {
      if (DEFAULT_PASSCODES.includes(env.ADMIN_PASSCODE)) fail("ADMIN_PASSCODE", "must be changed from the default in production");
      if (env.PRESENTER_PASSCODE && DEFAULT_PASSCODES.includes(env.PRESENTER_PASSCODE)) {
        fail("PRESENTER_PASSCODE", "must be changed from the default in production, or left empty");
      }
    }
  });

export type Config = z.infer<typeof envSchema>;

/** Parses env vars. Errors name the variable but never show its value. */
export function parseConfig(env: Record<string, string | undefined>): Config {
  // "NAME=" in a .env file means "not set".
  const present = Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== undefined && value.trim() !== ""),
  );
  const result = envSchema.safeParse(present);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment settings:\n${problems.join("\n")}`);
  }
  return result.data;
}
