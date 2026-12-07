import React from "react";
import { cn } from "./cn";

const fieldBase =
  "w-full rounded-2xl border bg-elevated px-4 text-[15px] text-ink placeholder:text-faint transition " +
  "focus:border-accent focus:bg-surface focus:outline-none focus:ring-4 focus:ring-accent/15 " +
  "disabled:cursor-not-allowed disabled:opacity-60";

// Label + control + hint/error. Use <Input label="Email" ... />.
export const Field = ({ label, hint, error, htmlFor, className, children }) => (
  <div className={cn("flex flex-col gap-1.5", className)}>
    {label && (
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
        {label}
      </label>
    )}
    {children}
    {error ? (
      <p className="text-xs text-danger">{error}</p>
    ) : hint ? (
      <p className="text-xs text-muted">{hint}</p>
    ) : null}
  </div>
);

export const Input = React.forwardRef(
  ({ label, hint, error, startIcon, endAdornment, className, wrapperClassName, id, ...rest }, ref) => {
    const inputId = id || rest.name;
    return (
      <Field label={label} hint={hint} error={error} htmlFor={inputId} className={wrapperClassName}>
        <div className="relative">
          {startIcon && (
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint">
              {startIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              fieldBase,
              "h-12",
              startIcon && "pl-11",
              endAdornment && "pr-11",
              error ? "border-danger" : "border-transparent",
              className,
            )}
            {...rest}
          />
          {endAdornment && (
            <span className="absolute right-1.5 top-1/2 -translate-y-1/2">{endAdornment}</span>
          )}
        </div>
      </Field>
    );
  },
);
Input.displayName = "Input";

export const Textarea = React.forwardRef(
  ({ label, hint, error, className, id, ...rest }, ref) => (
    <Field label={label} hint={hint} error={error} htmlFor={id || rest.name}>
      <textarea
        ref={ref}
        id={id || rest.name}
        className={cn(fieldBase, "py-2.5", error ? "border-danger" : "border-transparent", className)}
        {...rest}
      />
    </Field>
  ),
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef(
  ({ label, hint, error, className, wrapperClassName, children, id, ...rest }, ref) => (
    <Field label={label} hint={hint} error={error} htmlFor={id || rest.name} className={wrapperClassName}>
      <select
        ref={ref}
        id={id || rest.name}
        className={cn(fieldBase, "h-12", error ? "border-danger" : "border-transparent", className)}
        {...rest}
      >
        {children}
      </select>
    </Field>
  ),
);
Select.displayName = "Select";

export default Input;
