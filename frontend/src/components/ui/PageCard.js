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

// Centered, comfortable reading width on large monitors while staying full-width on phones.
export const PageBody = ({ className, children }) => (
  <div className={cn("mx-auto w-full max-w-4xl px-4 pb-10 pt-5 sm:px-8 sm:pt-7", className)}>
    {children}
  </div>
);

// Clean title, short explanation and the page's main buttons.
export const PageHeader = ({ title, subtitle, actions }) => (
  <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-xl font-bold leading-tight tracking-tight text-ink sm:text-2xl">{title}</h1>
      {subtitle && <p className="mt-1 text-xs text-muted sm:text-sm">{subtitle}</p>}
    </div>
    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
  </header>
);

export default PageCard;
