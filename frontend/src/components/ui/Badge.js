import React from "react";
import { cn } from "./cn";

// Count bubble. Renders nothing for 0.
export const CountBadge = ({ count, max = 99, className, tone = "accent" }) => {
  if (!count) return null;
  return (
    <span
      className={cn(
        "inline-flex h-[20px] min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none",
        tone === "danger" || tone === "orange" ? "bg-orange text-white" : "bg-accent text-on-accent",
        className,
      )}
    >
      {count > max ? `${max}+` : count}
    </span>
  );
};

// Wrap an icon: <Dot count={3}><Bell/></Dot>
export const Indicator = ({ count, children, tone = "danger" }) => (
  <span className="relative inline-flex">
    {children}
    {count > 0 && (
      <CountBadge
        count={count}
        tone={tone}
        className="absolute -right-2.5 -top-2 !h-[18px] !min-w-[18px] text-[10px]"
      />
    )}
  </span>
);

export const Chip = ({ children, active, onClick, className, tone }) => {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition",
        active
          ? "bg-ink text-canvas"
          : tone === "accent"
            ? "bg-accent/10 text-accent"
            : "bg-elevated text-muted hover:text-ink",
        className,
      )}
    >
      {children}
    </Tag>
  );
};

export default CountBadge;
