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
  type UsageReport,
  type UsageSummary,
} from "@signstage/shared";
import { visitorId } from "./visitor";

const PASSCODE_KEY = "signstage.passcode";

/** Optional team passcode (admin). Everyone else uses the app with an anonymous device id. */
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
  /** Defaults to the passcode saved for this tab, if any. */
  passcode?: string | null;
  /** Return the response as a Blob (audio). */
  blob?: boolean;
};

export async function request(url: string, options: RequestOptions = {}): Promise<unknown> {
  try {
    return await send(url, options);
  } catch (e) {
    // A saved passcode that the server no longer accepts: forget it and carry on without it.
    if (e instanceof ApiError && e.code === "invalid_passcode" && options.passcode === undefined && passcode.get()) {
      passcode.clear();
      return send(url, options);
    }
    throw e;
  }
}

async function send(url: string, options: RequestOptions): Promise<unknown> {
  const headers: Record<string, string> = { "x-visitor-id": visitorId() };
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

export async function listPresentations(): Promise<PresentationSummary[]> {
  return presentationSummarySchema.array().parse(await request("/api/presentations"));
}

export async function mintRealtimeSecret(
  body: RealtimeSecretRequest,
): Promise<RealtimeSecretResponse> {
  const res = await request("/api/realtime/secret", { method: "POST", body });
  return realtimeSecretResponseSchema.parse(res);
}

export async function getMe(): Promise<Me> {
  return meSchema.parse(await request("/api/me"));
}

export async function getUsage(): Promise<UsageSummary> {
  return usageSummarySchema.parse(await request("/api/usage"));
}

/** Checks a team passcode and keeps it for this tab when it is right. */
export async function signInWithPasscode(code: string): Promise<Me> {
  const me = meSchema.parse(await request("/api/me", { passcode: code }));
  if (me.role !== "visitor") passcode.set(code);
  return me;
}

export type UsagePeriod = "7" | "30" | "all";

/** Admin only: the anonymous usage summary for /usage. */
export async function getUsageReport(days: UsagePeriod): Promise<UsageReport> {
  return (await request(`/api/analytics/summary?days=${days}`)) as UsageReport;
}

/** Admin only: every usage event as a CSV file. */
export async function downloadUsageCsv(days: UsagePeriod): Promise<Blob> {
  return (await request(`/api/analytics/events.csv?days=${days}`, { blob: true })) as Blob;
}
