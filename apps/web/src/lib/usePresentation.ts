import { useCallback, useEffect, useState } from "react";
import type { Presentation, UpdatePresentation } from "@signstage/shared";
import { ApiError } from "./api";
import { getPresentation, updatePresentation } from "./presentationApi";

const message = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

/** Loads a presentation and saves changes to it. */
export function usePresentation(id: string | undefined) {
  const [presentation, setPresentation] = useState<Presentation>();
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    if (!id) return;
    let current = true;
    getPresentation(id).then(
      (p) => current && setPresentation(p),
      (e: unknown) => current && setLoadError(message(e)),
    );
    return () => {
      current = false;
    };
  }, [id]);

  const update = useCallback(
    async (patch: UpdatePresentation) => {
      if (!id) return;
      setPresentation((p) => (p ? { ...p, ...patch } : p));
      try {
        setPresentation(await updatePresentation(id, patch));
        setSaveError("");
      } catch (e) {
        setSaveError(`Not saved: ${message(e)}`);
      }
    },
    [id],
  );

  return { presentation, setPresentation, update, loadError, saveError, setSaveError };
}
