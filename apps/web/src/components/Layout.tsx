import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { setUsageRole, track } from "../lib/analytics";

/** The page name without talk ids or room codes, so the counts stay anonymous. */
const pageName = (path: string) =>
  path.replace(/^\/p\/[^/]+/, "/p/:id").replace(/^\/r\/[^/]+/, "/r/:code").slice(0, 80);

// React's development StrictMode runs effects twice; count one view per page change.
let lastView = { page: "", t: 0 };

/** Skip link plus the page. Each page draws its own app bar. */
export function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname.startsWith("/r/")) setUsageRole("audience");
    const page = pageName(pathname);
    if (lastView.page === page && Date.now() - lastView.t < 1000) return;
    lastView = { page, t: Date.now() };
    track("page_view", { page });
  }, [pathname]);

  return (
    <>
      <a href="#main" className="sr-only rounded-lg bg-plum-9 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50">
        Skip to main content
      </a>
      <Outlet />
    </>
  );
}
