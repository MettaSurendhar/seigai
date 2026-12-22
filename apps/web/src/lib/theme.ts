import { useCallback, useEffect, useState } from "react";

export type Mode = "light" | "dark";
const KEY = "signstage.mode";

const current = (): Mode => (document.documentElement.dataset.mode === "dark" ? "dark" : "light");

/** Light or dark, saved per device. index.html applies it before first paint. */
export function useTheme() {
  const [mode, setMode] = useState<Mode>(current);

  useEffect(() => {
    const observer = new MutationObserver(() => setMode(current()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
    return () => observer.disconnect();
  }, []);

  const toggle = useCallback(() => {
    const next: Mode = current() === "dark" ? "light" : "dark";
    document.documentElement.dataset.mode = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
  }, []);

  return { mode, toggle };
}
