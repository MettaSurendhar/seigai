/**
 * Anonymous ids made in this browser. The device id lets SignStage keep your talks
 * apart from other people's without an account; the session id groups one visit.
 * Neither contains anything about you.
 */
const DEVICE_KEY = "signstage.device";
const SESSION_KEY = "signstage.visit";

function uuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Older browsers and plain-HTTP pages without randomUUID.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function stored(storage: Storage | undefined, key: string): string {
  try {
    const old = storage?.getItem(key);
    if (old && /^[0-9a-f-]{36}$/i.test(old)) return old;
    const id = uuid();
    storage?.setItem(key, id);
    return id;
  } catch {
    // Storage blocked (private mode): an id for this page load only.
    return memo[key] ??= uuid();
  }
}
const memo: Record<string, string> = {};

const safe = (get: () => Storage) => {
  try {
    return get();
  } catch {
    return undefined;
  }
};

export const visitorId = (): string => stored(safe(() => localStorage), DEVICE_KEY);
export const visitSessionId = (): string => stored(safe(() => sessionStorage), SESSION_KEY);
