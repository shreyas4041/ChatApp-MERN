import React, { useState } from "react";
import { cn } from "./cn";
import getAvatarUrl from "../../utils/avatarUtils";

// Stable colour per name so fallbacks look distinct.
const FALLBACKS = [
  "bg-rose-500", "bg-orange", "bg-amber-500", "bg-emerald-500",
  "bg-teal-500", "bg-sky-500", "bg-violet-500", "bg-fuchsia-500",
];
const colorFor = (name = "") =>
  FALLBACKS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % FALLBACKS.length];

const DOT = { online: "bg-success", busy: "bg-danger" };

/**
 * Avatar with optional presence dot.
 *  - src:     a stored avatar path (resolved to a full URL) or `rawSrc` URL
 *  - presence: "online" | "busy" | "offline" (offline shows no dot)
 */
const Avatar = ({ src, rawSrc, name = "", size = 44, presence, ring, icon, round, className }) => {
  const [failed, setFailed] = useState(false);
  // Users without a custom photo get coloured initials, not the stock image.
  const hasPhoto = Boolean(src) && !/default\.jpg$/.test(src);
  const url = rawSrc || (hasPhoto ? getAvatarUrl(src) : null);
  const showImage = url && !failed;

  return (
    <span
      className={cn("relative inline-flex shrink-0", className)}
      style={{ width: size, height: size }}
    >
      <span
        className={cn(
          "flex h-full w-full items-center justify-center overflow-hidden font-semibold text-white",
          round ? "rounded-full" : "rounded-[28%]",
          !showImage && (icon ? "bg-accent text-on-accent" : colorFor(name)),
          ring && "ring-2 ring-accent",
        )}
        style={{ fontSize: Math.max(12, size * 0.38) }}
      >
        {showImage ? (
          <img
            src={url}
            alt={name}
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          icon || name?.[0]?.toUpperCase() || "?"
        )}
      </span>
      {(presence === "online" || presence === "busy") && (
        <span
          className={cn(
            "absolute bottom-0 right-0 rounded-full ring-2 ring-surface",
            DOT[presence],
          )}
          style={{ width: Math.max(10, size * 0.26), height: Math.max(10, size * 0.26) }}
        />
      )}
    </span>
  );
};

export default Avatar;
