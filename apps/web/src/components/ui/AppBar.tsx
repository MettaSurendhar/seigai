import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";
import { ThemeToggle } from "./ThemeToggle";

export function Logo({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 text-lg font-extrabold text-heading">
      <span className="logo-mark"><Icon name="sign" /></span>
      <span className="max-sm:sr-only">SignStage</span>
    </Link>
  );
}

/** Sticky top bar: logo, optional breadcrumb, actions on the right (theme toggle always). */
export function AppBar({ crumbs, children, start }: { crumbs?: ReactNode; children?: ReactNode; start?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1480px] items-center gap-3 px-4 sm:gap-4 sm:px-6">
        {start ?? <Logo />}
        {crumbs && (
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-muted">
            <Icon name="chev-r" className="max-sm:hidden" />
            {crumbs}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          {children}
        </div>
      </div>
    </header>
  );
}
