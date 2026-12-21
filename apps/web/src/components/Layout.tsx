import { useEffect, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { getHealth } from "../lib/api";

export function Layout() {
  const [mock, setMock] = useState(false);

  useEffect(() => {
    // Pages report connection errors themselves; this only drives the badge.
    getHealth().then(
      (health) => setMock(health.mock),
      () => undefined,
    );
  }, []);

  return (
    <div className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-8">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <Link to="/" className="text-2xl font-bold">
          SignStage
        </Link>
        {mock && (
          <span className="rounded-lg border-2 border-amber-700 px-3 py-1 text-base font-semibold text-amber-900 dark:border-amber-300 dark:text-amber-200">
            Mock mode: no API minutes used
          </span>
        )}
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
