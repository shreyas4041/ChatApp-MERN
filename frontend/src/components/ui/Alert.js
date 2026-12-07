import React from "react";
import { cn } from "./cn";

const TONES = {
  error: "bg-danger/10 text-danger",
  warning: "bg-warn/10 text-warn",
  info: "bg-accent/10 text-accent",
  success: "bg-success/10 text-success",
};

const Alert = ({ tone = "error", children, action, className }) => (
  <div
    role="alert"
    className={cn(
      "flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm",
      TONES[tone],
      className,
    )}
  >
    <span className="min-w-0">{children}</span>
    {action}
  </div>
);

export default Alert;
