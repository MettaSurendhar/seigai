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
      <a href="#main" className="sr-only rounded-lg bg-blue-800 px-4 py-2 text-white focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50">
        Skip to main content
      </a>
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Main" className="flex items-center gap-6">
          <Link to="/" className="text-2xl font-bold">SignStage</Link>
          <Link to="/about" className="underline underline-offset-4">About</Link>
        </nav>
        {mock && (
          <span className="rounded-lg border-2 border-amber-700 px-3 py-1 text-base font-semibold text-amber-900 dark:border-amber-300 dark:text-amber-200">
            Mock mode: no API minutes used
          </span>
        )}
      </header>
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
    </div>
  );
}
