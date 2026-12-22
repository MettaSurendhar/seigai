import {
  healthSchema,
  meSchema,
  type Me,
  presentationSummarySchema,
  realtimeSecretResponseSchema,
  usageSummarySchema,
  type Health,
  type PresentationSummary,
  type RealtimeSecretRequest,
  type RealtimeSecretResponse,
  type UsageSummary,
} from "@signstage/shared";

const PASSCODE_KEY = "signstage.passcode";

export const passcode = {
  get: () => sessionStorage.getItem(PASSCODE_KEY),
  set: (value: string) => sessionStorage.setItem(PASSCODE_KEY, value),
  clear: () => sessionStorage.removeItem(PASSCODE_KEY),
};

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Defaults to the passcode saved for this tab. */
  passcode?: string | null;
  /** Return the response as a Blob (audio). */
  blob?: boolean;
};

export async function request(url: string, options: RequestOptions = {}): Promise<unknown> {
  const headers: Record<string, string> = {};
  // Encoded because HTTP headers cannot carry every character.
  const code = options.passcode === undefined ? passcode.get() : options.passcode;
  if (code) headers["x-presenter-passcode"] = encodeURIComponent(code);
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError("network", "Can't reach the SignStage server. Check that it is running.");
  }
  if (res.ok && options.blob) return res.blob();
  if (res.status === 204) return undefined;
  const body: unknown = await res.json().catch(() => undefined);
  if (res.ok) return body;
  const error = (body as { error?: { code?: string; message?: string } } | undefined)?.error;
  throw new ApiError(
    error?.code ?? `http_${res.status}`,
    error?.message ?? `The server is not responding properly (error ${res.status}). Try again.`,
  );
}

export async function getHealth(): Promise<Health> {
  return healthSchema.parse(await request("/api/health", { passcode: null }));
}

export async function listPresentations(
  code: string | null = passcode.get(),
): Promise<PresentationSummary[]> {
  const body = await request("/api/presentations", { passcode: code });
  return presentationSummarySchema.array().parse(body);
}

export async function mintRealtimeSecret(
  body: RealtimeSecretRequest,
): Promise<RealtimeSecretResponse> {
  const res = await request("/api/realtime/secret", { method: "POST", body, passcode: passcode.get() });
  return realtimeSecretResponseSchema.parse(res);
}

export async function getMe(): Promise<Me> {
  return meSchema.parse(await request("/api/me"));
}

export async function getUsage(): Promise<UsageSummary> {
  return usageSummarySchema.parse(await request("/api/usage", { passcode: passcode.get() }));
}
