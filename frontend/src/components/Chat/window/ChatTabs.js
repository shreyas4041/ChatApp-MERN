import React, { useId } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "../../../i18n";
import { SPRING_SNAPPY } from "../../../utils/motion";
import { cn } from "../../ui";

const TABS = [
  ["chat", "tabs.chat"],
  ["shared", "tabs.shared"],
  ["notes", "tabs.notes"],
];

/** Switches the open chat between its messages, shared files and notes. */
const ChatTabs = ({ value, onChange }) => {
  const { t } = useTranslation();
  const underlineId = useId();
  return (
    <div role="tablist" className="flex shrink-0 gap-6 border-b border-line px-4 sm:px-6">
      {TABS.map(([key, labelKey]) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(key)}
            className={cn(
              "relative -mb-px pb-2.5 text-sm font-semibold transition-colors",
              active ? "text-ink" : "text-muted hover:text-ink",
            )}
          >
            {t(labelKey)}
            {active && (
              <motion.span
                layoutId={underlineId}
                transition={SPRING_SNAPPY}
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-accent"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
};

export default ChatTabs;
