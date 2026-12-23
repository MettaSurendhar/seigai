import { useEffect, useState } from "react";
import { getHealth } from "./api";

/** Whether the AI step of the context fixer is on (false until known). */
export function useAiFixes(): boolean {
  const [ai, setAi] = useState(false);
  useEffect(() => {
    getHealth().then((h) => setAi(h.ai === true), () => undefined);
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
