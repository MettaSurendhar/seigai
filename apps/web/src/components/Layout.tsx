import { Outlet } from "react-router-dom";

/** Skip link plus the page. Each page draws its own app bar. */
export function Layout() {
  return (
    <>
      <a href="#main" className="sr-only rounded-lg bg-plum-9 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50">
        Skip to main content
      </a>
      <Outlet />
    </>
  );
}
