import React from "react";
import { useTranslation } from "../../../i18n";
import { cn } from "../../ui";

const TABS = [
  ["chat", "tabs.chat"],
  ["shared", "tabs.shared"],
  ["notes", "tabs.notes"],
];

/** Switches the open chat between its messages, shared files and notes. */
const ChatTabs = ({ value, onChange }) => {
  const { t } = useTranslation();
  return (
    <div role="tablist" className="flex shrink-0 gap-6 border-b border-line px-4 sm:px-6">
      {TABS.map(([key, labelKey]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={cn(
            "-mb-px border-b-2 pb-2 text-sm font-semibold transition",
            value === key ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {t(labelKey)}
        </button>
      ))}
    </div>
  );
};

export default ChatTabs;
