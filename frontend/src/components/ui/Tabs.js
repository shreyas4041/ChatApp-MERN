import React from "react";
import { cn } from "./cn";

// Pill switcher. tabs: [{ value, label, badge?, icon? }]
const Tabs = ({ tabs, value, onChange, className, fullWidth }) => (
  <div
    role="tablist"
    className={cn(
      "no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-elevated p-1",
      fullWidth ? "w-full" : "w-fit",
      className,
    )}
  >
    {tabs.map((tab) => {
      const selected = tab.value === value;
      return (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={selected}
          onClick={() => onChange(tab.value)}
          className={cn(
            "flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition",
            fullWidth && "flex-1",
            selected ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {tab.icon}
          {tab.label}
          {tab.badge > 0 && (
            <span className="rounded-full bg-orange px-1.5 text-[11px] font-bold leading-[18px] text-white">
              {tab.badge}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export default Tabs;
