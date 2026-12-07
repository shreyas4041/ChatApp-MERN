import React from "react";
import { SignalLow, WifiOff } from "lucide-react";
import { cn } from "../ui";

const NetworkWarning = ({ state, className }) => {
  if (!state) return null;
  const Icon = state === "lost" ? WifiOff : SignalLow;
  return (
    <div
      role="status"
      className={cn(
        "pointer-events-none flex items-center gap-2 rounded-full bg-warn px-3.5 py-1.5 text-xs font-semibold text-black shadow-float",
        className,
      )}
    >
      <Icon size={15} />
      {state === "lost" ? "Connection lost. Reconnecting…" : "Weak network. Audio or video may break up."}
    </div>
  );
};

export default NetworkWarning;
