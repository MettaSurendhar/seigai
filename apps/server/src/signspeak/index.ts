import type { Config } from "../config";
import { MockFeedback, MockRealtimeSecrets, MockTts, MockUsage } from "../mock/signspeak";
import { createSignSpeakClient } from "./client";
import { SignSpeakFeedback, type FeedbackSender } from "./feedback";
import { SignSpeakRealtimeSecrets, type RealtimeSecrets } from "./realtimeSecrets";
import { SignSpeakTts, type SpeechSynth } from "./tts";
import { SignSpeakUsage, type UsageReader } from "./usage";

export type SignSpeakServices = {
  mock: boolean;
  secrets: RealtimeSecrets;
  usage: UsageReader;
  tts: SpeechSynth;
  feedback: FeedbackSender;
};

/** Picks real or mock Sign-Speak services. Mock mode makes no network calls. */
export function createSignSpeakServices(config: Config): SignSpeakServices {
  if (config.MOCK_SIGN_SPEAK) return createMockServices();
  const request = createSignSpeakClient(config);
  return {
    mock: false,
    secrets: new SignSpeakRealtimeSecrets(request, config),
    usage: new SignSpeakUsage(request),
    tts: new SignSpeakTts(request, config),
    feedback: new SignSpeakFeedback(request),
  };
}

export function createMockServices(changes: Partial<SignSpeakServices> = {}): SignSpeakServices {
  return {
    mock: true,
    secrets: new MockRealtimeSecrets(),
    usage: new MockUsage(),
    tts: new MockTts(),
    feedback: new MockFeedback(),
    ...changes,
  };
}
