import React from "react";
import { cn } from "./cn";

const SIZES = { sm: "h-8 w-8", md: "h-10 w-10", lg: "h-12 w-12" };
const TONES = {
  ghost: "text-muted hover:bg-elevated hover:text-ink",
  accent: "text-accent hover:bg-accent/10",
  solid: "bg-accent text-on-accent hover:brightness-110",
  danger: "text-danger hover:bg-danger/10",
  overlay: "bg-black/55 text-white hover:bg-black/75",
};

// Always pass `label`: it is the accessible name and the hover tooltip.
const IconButton = React.forwardRef(
  ({ label, size = "md", tone = "ghost", active, className, children, ...rest }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full transition",
        "disabled:cursor-not-allowed disabled:opacity-40",
        SIZES[size],
        TONES[tone],
        active && "bg-accent/10 text-accent",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  ),
);
IconButton.displayName = "IconButton";

export default IconButton;
