import { useEffect } from "react";

/** Sets the browser tab title, so screen reader users know which page they are on. */
export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title ? `${title} · SignStage` : "SignStage";
  }, [title]);
}
