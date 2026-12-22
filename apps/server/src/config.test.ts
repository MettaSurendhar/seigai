import { describe, expect, it } from "vitest";
import { parseConfig } from "./config";

describe("parseConfig", () => {
  it("defaults to safe mock mode", () => {
    const config = parseConfig({});
    expect(config).toMatchObject({ PORT: 8787, MOCK_SIGN_SPEAK: true, MAX_SESSION_SECONDS: 600 });
  });

  it("treats empty values as not set", () => {
    const config = parseConfig({ PORT: "", ANTHROPIC_API_KEY: "" });
    expect(config.PORT).toBe(8787);
    expect(config.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it.each([undefined, "", "s8k_sk_xxx"])("needs a real key in real mode (%s)", (key) => {
    expect(() => parseConfig({ MOCK_SIGN_SPEAK: "false", SIGN_SPEAK_API_KEY: key })).toThrow(
      /SIGN_SPEAK_API_KEY/,
    );
  });

  it("refuses default passcodes in production", () => {
    expect(() => parseConfig({ NODE_ENV: "production" })).toThrow(/ADMIN_PASSCODE/);
    expect(() => parseConfig({ NODE_ENV: "production", ADMIN_PASSCODE: "two", PRESENTER_PASSCODE: "change-me" })).toThrow(/PRESENTER_PASSCODE/);
    expect(parseConfig({ NODE_ENV: "production", ADMIN_PASSCODE: "two" }).PRESENTER_PASSCODE).toBeUndefined();
  });

  it("rejects a mistyped flag and never prints values", () => {
    const env = { MOCK_SIGN_SPEAK: "flase", SIGN_SPEAK_API_KEY: "s8k_sk_private" };
    expect(() => parseConfig(env)).toThrow(/MOCK_SIGN_SPEAK/);
    expect(() => parseConfig(env)).not.toThrow(/s8k_sk_private|flase/);
  });
});
