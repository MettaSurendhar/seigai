import { useEffect, useState } from "react";
import { getHealth } from "./api";

/** Whether the server runs in mock mode (undefined until known). */
export function useMockMode(): boolean | undefined {
  const [mock, setMock] = useState<boolean>();
  useEffect(() => {
    getHealth().then((h) => setMock(h.mock), () => undefined);
  }, []);
  return mock;
}
