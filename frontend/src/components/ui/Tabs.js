import React, { useId } from "react";
import { motion } from "framer-motion";
import { SPRING_SNAPPY } from "../../utils/motion";
import { cn } from "./cn";

// Pill switcher with smooth shared-layout active indicator.
const Tabs = ({ tabs, value, onChange, className, fullWidth }) => {
  const pillId = useId();
  return (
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
              "relative flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-colors",
              fullWidth && "flex-1",
              selected ? "text-ink" : "text-muted hover:text-ink",
            )}
          >
            {selected && (
              <motion.span
                layoutId={pillId}
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-xl bg-surface shadow-sm"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              {tab.icon}
              {tab.label}
              {tab.badge > 0 && (
                <span className="rounded-full bg-orange px-1.5 text-[11px] font-bold leading-[18px] text-white">
                  {tab.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default Tabs;
