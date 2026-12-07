import clsx from "clsx";

// Joins class names, skipping falsy values: cn("a", cond && "b")
export const cn = (...args) => clsx(args);
export default cn;
