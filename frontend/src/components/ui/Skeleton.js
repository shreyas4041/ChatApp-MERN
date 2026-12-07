import React from "react";
import { cn } from "./cn";

const Skeleton = ({ className }) => (
  <div className={cn("animate-pulse rounded-lg bg-elevated", className)} />
);

export default Skeleton;
