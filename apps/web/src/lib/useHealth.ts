import { useEffect, useState } from "react";
import { getHealth } from "./api";

/** Whether the AI step of the context fixer is on, and until when it is paused by a rate limit. */
export function useAiFixes(): { on: boolean; pausedUntil?: number } {
  const [ai, setAi] = useState<{ on: boolean; pausedUntil?: number }>({ on: false });
  useEffect(() => {
    getHealth().then((h) => setAi({ on: h.ai === true, pausedUntil: h.aiPausedUntil }), () => undefined);
  }, []);
  return ai;
}

/** Whether the server runs in mock mode (undefined until known). */
export function useMockMode(): boolean | undefined {
  const [mock, setMock] = useState<boolean>();
  useEffect(() => {
    getHealth().then((h) => setMock(h.mock), () => undefined);
  }, []);
  return mock;
}
