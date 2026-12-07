import React from "react";
import { cn } from "./cn";

const EmptyState = ({ icon, title, children, className }) => (
  <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
    {icon && (
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent/10 text-accent">
        {icon}
      </div>
    )}
    {title && <h3 className="mb-1 text-base font-semibold text-ink">{title}</h3>}
    {children && <p className="max-w-xs text-sm text-muted">{children}</p>}
  </div>
);

export default EmptyState;
