import { z } from "zod";
import { iceServerSchema, type RealtimeMode } from "@signstage/shared";
import type { Config } from "../config";
import { logger } from "../logger";
import { SignSpeakError, type SignSpeakRequest } from "./client";

export type MintedSecret = {
  clientSecret: string;
  expiresAt: number;
  iceServers: z.infer<typeof iceServerSchema>[];
  callsUrl: string;
  mode: RealtimeMode;
  attempts: { mode: RealtimeMode; code: string }[];
};

export type SecretMetadata = Record<string, string>;

/** Mints one-call client secrets for the browser. Real and mock versions exist. */
export interface RealtimeSecrets {
  mintPresenter(startMode: RealtimeMode, metadata: SecretMetadata): Promise<MintedSecret>;
  /** Speech recognition for one audience question. `hint` lists names and terms. */
  mintQuestion(hint: string, metadata: SecretMetadata): Promise<MintedSecret>;
}

type SlrConfig = Pick<Config, "SIGN_SPEAK_LIVE_MODEL" | "SIGN_SPEAK_INTERIM_MODEL">;

const NEXT_MODE: Record<RealtimeMode, RealtimeMode | undefined> = { A: "B", B: "C", C: undefined };
const SECRET_LIFETIME_SECONDS = 60;

/** The client-secret request for each mode (docs/03, checked against the live docs). */
export function buildSecretRequest(mode: RealtimeMode, config: SlrConfig, metadata: SecretMetadata) {
  const slr: Record<string, unknown> = {
    model: config.SIGN_SPEAK_LIVE_MODEL,
    interim: { model: config.SIGN_SPEAK_INTERIM_MODEL, rate_hz: 2 },
    fps: 15,
  };
  const betas: string[] = [];
  if (mode === "A") {
    slr.continuous = true;
    slr.eagerness = "balanced";
    betas.push("slr-continuous");
  }
  if (mode !== "C") {
    slr.sign_activity_detection = { enabled: true, autotrigger: true };
    betas.push("sign-activity-detection");
  }
  return {
    body: {
      expires_after_seconds: SECRET_LIFETIME_SECONDS,
      session: { modalities: ["slr"], slr, metadata },
    },
    headers: (betas.length > 0 ? { "Sign-Speak-Beta": betas.join(", ") } : {}) as Record<string, string>,
  };
}

/** True when the account refused a preview feature, so a simpler mode may work. */
export function isPreviewRejection(error: unknown): boolean {
  if (!(error instanceof SignSpeakError)) return false;
  if (error.code === "beta_required" || error.code === "unknown_beta") return true;
  const where = `${error.param ?? ""} ${error.message}`;
  return (
    error.code === "invalid_parameter" &&
    /continuous|sign_activity|eagerness|hotsign/i.test(where)
  );
}

const secretResponseSchema = z.object({
  client_secret: z.object({
    value: z.string().startsWith("s8k_cs_"),
    expires_at: z.number(),
  }),
  ice_servers: z.array(iceServerSchema).default([]),
});

export class SignSpeakRealtimeSecrets implements RealtimeSecrets {
  constructor(
    private readonly request: SignSpeakRequest,
    private readonly config: SlrConfig & Pick<Config, "SIGN_SPEAK_BASE_URL" | "SIGN_SPEAK_ASR_MODEL">,
  ) {}

  async mintQuestion(hint: string, metadata: SecretMetadata): Promise<MintedSecret> {
    const raw = await this.request("/realtime/client_secrets", {
      method: "POST",
      body: {
        expires_after_seconds: SECRET_LIFETIME_SECONDS,
        session: {
          modalities: ["asr"],
          asr: { model: this.config.SIGN_SPEAK_ASR_MODEL, hint: hint.slice(0, 1000) },
          metadata,
        },
      },
    });
    const parsed = secretResponseSchema.parse(raw);
    return {
      clientSecret: parsed.client_secret.value,
      expiresAt: parsed.client_secret.expires_at,
      iceServers: parsed.ice_servers,
      callsUrl: `${this.config.SIGN_SPEAK_BASE_URL}/realtime/calls`,
      mode: "C",
      attempts: [],
    };
  }

  async mintPresenter(startMode: RealtimeMode, metadata: SecretMetadata): Promise<MintedSecret> {
    const attempts: MintedSecret["attempts"] = [];
    let mode: RealtimeMode | undefined = startMode;
    while (mode) {
      try {
        const raw = await this.request("/realtime/client_secrets", {
          method: "POST",
          ...buildSecretRequest(mode, this.config, metadata),
        });
        const parsed = secretResponseSchema.parse(raw);
        return {
          clientSecret: parsed.client_secret.value,
          expiresAt: parsed.client_secret.expires_at,
          iceServers: parsed.ice_servers,
          callsUrl: `${this.config.SIGN_SPEAK_BASE_URL}/realtime/calls`,
          mode,
          attempts,
        };
      } catch (error) {
        const next: RealtimeMode | undefined = NEXT_MODE[mode];
        if (!next || !isPreviewRejection(error)) throw error;
        const code = (error as SignSpeakError).code;
        attempts.push({ mode, code });
        logger.warn(`Mode ${mode} was refused (${code}); trying mode ${next}`);
        mode = next;
      }
    }
    throw new Error("No recognition mode left to try");
  }
}
