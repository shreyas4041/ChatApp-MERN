import React from "react";
import { cn } from "./cn";
import Spinner from "./Spinner";

const VARIANTS = {
  primary:
    "bg-accent text-on-accent hover:brightness-110 active:brightness-95 shadow-sm",
  soft: "bg-accent/10 text-accent hover:bg-accent/15",
  outline: "border border-line text-ink hover:bg-elevated",
  ghost: "text-muted hover:bg-elevated hover:text-ink",
  danger: "bg-danger text-white hover:brightness-110",
  "danger-soft": "bg-danger/10 text-danger hover:bg-danger/15",
  "danger-outline": "border border-danger/40 text-danger hover:bg-danger/10",
};

const SIZES = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-xl",
};

// `as` lets a Button render a router <Link>: <Button as={Link} to="/x">
const Button = React.forwardRef(
  (
    {
      as: Tag = "button",
      variant = "primary",
      size = "md",
      loading = false,
      fullWidth = false,
      startIcon,
      endIcon,
      className,
      children,
      disabled,
      type,
      ...rest
    },
    ref,
  ) => (
    <Tag
      ref={ref}
      type={Tag === "button" ? type || "button" : undefined}
      disabled={Tag === "button" ? disabled || loading : undefined}
      aria-disabled={disabled || loading || undefined}
      className={cn(
        "inline-flex select-none items-center justify-center whitespace-nowrap font-semibold transition",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        fullWidth && "w-full",
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : startIcon}
      {children}
      {!loading && endIcon}
    </Tag>
  ),
);
Button.displayName = "Button";

export default Button;
