import { randomUUID } from "node:crypto";
import type { RealtimeMode } from "@signstage/shared";
import { logger } from "../logger";
import type { Correction, FeedbackSender } from "../signspeak/feedback";
import type { MintedSecret, RealtimeSecrets } from "../signspeak/realtimeSecrets";
import type { SpeechSynth } from "../signspeak/tts";
import type { Usage, UsageReader } from "../signspeak/usage";
import { silentMp3, speakingSeconds } from "./silentMp3";

/** Fake secrets: the web app replays a fixture instead of calling Sign-Speak. */
export class MockRealtimeSecrets implements RealtimeSecrets {
  async mintPresenter(startMode: RealtimeMode): Promise<MintedSecret> {
    return {
      clientSecret: `s8k_cs_mock_${randomUUID()}`,
      expiresAt: Math.floor(Date.now() / 1000) + 60,
      iceServers: [],
      callsUrl: "mock://realtime/calls",
      mode: startMode,
      attempts: [],
    };
  }

  async mintQuestion(): Promise<MintedSecret> {
    return this.mintPresenter("C");
  }
}

/** Pretends the account has 100 minutes and has used none. */
export class MockUsage implements UsageReader {
  constructor(private readonly usage: Usage = { usedSeconds: 0, limitSeconds: 6000 }) {}

  async read(): Promise<Usage> {
    return this.usage;
  }
}

/** Silence as long as the line would take to say. */
export class MockTts implements SpeechSynth {
  async synthesize(text: string): Promise<{ mp3: Buffer }> {
    return { mp3: silentMp3(speakingSeconds(text)) };
  }
}

export class MockFeedback implements FeedbackSender {
  readonly sent: Correction[] = [];

  send(correction: Correction): void {
    this.sent.push(correction);
    logger.info("Mock: correction would be sent to Sign-Speak");
  }
}
