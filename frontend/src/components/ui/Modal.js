import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { FADE_IN, POP_IN, SLIDE_RIGHT } from "../../utils/motion";
import { cn } from "./cn";
import IconButton from "./IconButton";

const SIZES = { sm: "sm:max-w-sm", md: "sm:max-w-md", lg: "sm:max-w-xl", xl: "sm:max-w-3xl" };

// Locks page scroll while any overlay is open (supports nesting).
let lockCount = 0;
const useScrollLock = (active) => {
  useEffect(() => {
    if (!active) return undefined;
    lockCount += 1;
    document.body.style.overflow = "hidden";
    return () => {
      lockCount -= 1;
      if (lockCount === 0) document.body.style.overflow = "";
    };
  }, [active]);
};

const useEscape = (active, onClose) => {
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, onClose]);
};

/**
 * Dialog. On phones it becomes a full-screen sheet (mobileFull) so forms get
 * the whole viewport; from `sm` up it is a centred card.
 */
export const Modal = ({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  mobileFull = true,
  bare = false,
  className,
  bodyClassName,
}) => {
  useScrollLock(open);
  useEscape(open, onClose);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[1300] flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={typeof title === "string" ? title : undefined}
        >
          <motion.div
            {...FADE_IN}
            className="absolute inset-0 bg-black/60 backdrop-blur-[3px]"
            onClick={onClose}
          />
          <motion.div
            {...POP_IN}
            className={cn(
              "relative flex w-full flex-col bg-surface shadow-float",
              mobileFull
                ? "h-full sm:h-auto sm:max-h-[88dvh] sm:rounded-3xl"
                : "max-h-[92dvh] rounded-t-3xl sm:max-h-[88dvh] sm:rounded-3xl",
              SIZES[size],
              className,
            )}
          >
            {!bare && (
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 safe-top">
                <h2 className="min-w-0 truncate text-lg font-semibold text-ink">{title}</h2>
                <IconButton label="Close" size="sm" onClick={onClose}>
                  <X size={18} />
                </IconButton>
              </div>
            )}
            <div className={cn("scroll-thin min-h-0 flex-1 overflow-y-auto", !bare && "p-5", bodyClassName)}>
              {children}
            </div>
            {footer && (
              <div className="flex justify-end gap-2 border-t border-line px-5 py-4 safe-bottom">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

// Right-hand slide-over (profile / group info on tablets and phones).
export const Drawer = ({ open, onClose, children, label = "Panel" }) => {
  useScrollLock(open);
  useEscape(open, onClose);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[1250]" role="dialog" aria-modal="true" aria-label={label}>
          <motion.div {...FADE_IN} className="absolute inset-0 bg-black/50" onClick={onClose} />
          <motion.div
            {...SLIDE_RIGHT}
            className="absolute inset-y-0 right-0 w-[min(400px,100vw)] overflow-hidden bg-surface shadow-float"
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default Modal;
