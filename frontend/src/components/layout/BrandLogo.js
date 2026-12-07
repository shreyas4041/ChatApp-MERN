import React, { useId } from "react";
import { APP_NAME } from "../../config/appConfig";
import { cn } from "../ui";

// Vynora mark: geometric "V" with a luminous signal spark on an indigo-to-cyan gradient.
export const BrandMark = ({ size = 40, className }) => {
  const gradId = useId();
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center shadow-soft overflow-hidden", className)}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
    >
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="55%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="17" fill={`url(#${gradId})`} />
        <path
          d="M17 19.5L32 47.5L47 19.5"
          stroke="#FFFFFF"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="20.5" r="4.4" fill="#67E8F9" />
      </svg>
    </span>
  );
};

const BrandLogo = ({ size = 40, showName = true, className }) => (
  <span className={cn("inline-flex items-center gap-2.5", className)}>
    <BrandMark size={size} />
    {showName && (
      <span className="text-xl font-extrabold tracking-tight text-ink">{APP_NAME}</span>
    )}
  </span>
);

export default BrandLogo;
