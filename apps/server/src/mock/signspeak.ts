import { randomUUID } from "node:crypto";
import type { RealtimeMode } from "@signstage/shared";
import type { MintedSecret, RealtimeSecrets } from "../signspeak/realtimeSecrets";
import type { Usage, UsageReader } from "../signspeak/usage";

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
}

/** Pretends the account has 100 minutes and has used none. */
export class MockUsage implements UsageReader {
  constructor(private readonly usage: Usage = { usedSeconds: 0, limitSeconds: 6000 }) {}

  async read(): Promise<Usage> {
    return this.usage;
  }
}
