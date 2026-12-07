import React from "react";
import { cn } from "./cn";

// One rounded panel inside the app window (used by the non-chat pages).
const PageCard = ({ className, children }) => (
  <div
    className={cn(
      "scroll-thin min-h-0 min-w-0 flex-1 overflow-y-auto bg-surface md:rounded-[22px]",
      className,
    )}
  >
    {children}
  </div>
);

// Page content, using the whole panel width.
export const PageBody = ({ className, children }) => (
  <div className={cn("w-full px-4 pb-10 pt-6 sm:px-8 sm:pt-8", className)}>{children}</div>
);

// Large title, short explanation and the page's main buttons.
export const PageHeader = ({ title, subtitle, actions }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-ink">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </div>
    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
  </header>
);

export default PageCard;
