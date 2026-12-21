import type { Config } from "../config";

/** An error response from Sign-Speak, keeping its code and message for the UI. */
export class SignSpeakError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly param?: string,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  /** Return the body as bytes (audio) instead of JSON. */
  binary?: boolean;
};

type ErrorBody = {
  error?: { code?: string; message?: string; param?: string | null };
  request_id?: string;
};

export type SignSpeakRequest = (path: string, options?: RequestOptions) => Promise<unknown>;

/** Authenticated JSON calls to Sign-Speak. Never retries: quota matters. */
export function createSignSpeakClient(
  config: Pick<Config, "SIGN_SPEAK_BASE_URL" | "SIGN_SPEAK_API_KEY">,
  fetchImpl: typeof fetch = fetch,
): SignSpeakRequest {
  return async (path, { method = "GET", body, headers, binary = false } = {}) => {
    let res: Response;
    try {
      res = await fetchImpl(`${config.SIGN_SPEAK_BASE_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${config.SIGN_SPEAK_API_KEY ?? ""}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new SignSpeakError(0, "network_error", "Could not reach Sign-Speak.");
    }
    if (res.ok && binary) return Buffer.from(await res.arrayBuffer());
    const json: unknown = await res.json().catch(() => undefined);
    if (res.ok) return json;
    const parsed = (json ?? {}) as ErrorBody;
    throw new SignSpeakError(
      res.status,
      parsed.error?.code ?? `http_${res.status}`,
      parsed.error?.message ?? `Sign-Speak answered with HTTP ${res.status}.`,
      parsed.error?.param ?? undefined,
      parsed.request_id ?? res.headers.get("request-id") ?? undefined,
    );
  };
}
