import { fixtureSchema, type Fixture } from "../../lib/realtime/events";
import continuousCafka from "./continuous-cafka.json";
import disconnect from "./disconnect-mid-talk.json";
import manual from "./manual-utterances.json";

/** Event logs the mock replays. Save a real log from /dev/realtime to add one. */
export const fixtures: Fixture[] = [continuousCafka, manual, disconnect].map((f) =>
  fixtureSchema.parse(f),
);

export function fixtureFor(name: string | undefined, mode: string): Fixture {
  return (
    fixtures.find((f) => f.name === name) ??
    fixtures.find((f) => f.mode === mode) ??
    fixtures[0]!
  );
}
