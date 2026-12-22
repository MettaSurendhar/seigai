/** Per-device and all-device daily counters (in memory; they reset at midnight UTC or on restart). */
export class DailyLimits {
  private day = "";
  private perDevice = new Map<string, number>();
  private totals = new Map<string, number>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  /** Uses one unit of `kind`. False (and nothing counted) when a limit is reached. */
  take(device: string, kind: string, perDevice: number, allDevices = Number.POSITIVE_INFINITY): boolean {
    const today = this.now().toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.perDevice.clear();
      this.totals.clear();
    }
    const key = `${kind}:${device}`;
    const mine = this.perDevice.get(key) ?? 0;
    const all = this.totals.get(kind) ?? 0;
    if (mine >= perDevice || all >= allDevices) return false;
    this.perDevice.set(key, mine + 1);
    this.totals.set(kind, all + 1);
    return true;
  }
}
