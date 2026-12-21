import type { Config } from "../config";
import { MockRealtimeSecrets, MockUsage } from "../mock/signspeak";
import { createSignSpeakClient } from "./client";
import { SignSpeakRealtimeSecrets, type RealtimeSecrets } from "./realtimeSecrets";
import { SignSpeakUsage, type UsageReader } from "./usage";

export type SignSpeakServices = {
  mock: boolean;
  secrets: RealtimeSecrets;
  usage: UsageReader;
};

/** Picks real or mock Sign-Speak services. Mock mode makes no network calls. */
export function createSignSpeakServices(config: Config): SignSpeakServices {
  if (config.MOCK_SIGN_SPEAK) {
    return { mock: true, secrets: new MockRealtimeSecrets(), usage: new MockUsage() };
  }
  const request = createSignSpeakClient(config);
  return {
    mock: false,
    secrets: new SignSpeakRealtimeSecrets(request, config),
    usage: new SignSpeakUsage(request),
  };
}
