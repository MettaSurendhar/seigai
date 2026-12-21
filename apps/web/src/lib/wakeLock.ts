import { useEffect } from "react";

/** Keeps the screen on while `active` (room speaker mode). Ignored where unsupported. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    const request = () =>
      navigator.wakeLock.request("screen").then(
        (l) => (lock = l),
        () => undefined,
      );
    const onVisible = () => document.visibilityState === "visible" && void request();
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [active]);
}
