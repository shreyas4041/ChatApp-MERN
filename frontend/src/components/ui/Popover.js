import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "./cn";
import useMediaQuery from "../../hooks/useMediaQuery";

const GAP = 8;
const MARGIN = 8;

const place = (anchor, panel, placement) => {
  const [side, align = "start"] = placement.split("-");
  let top;
  let left;

  if (side === "bottom") top = anchor.bottom + GAP;
  else if (side === "top") top = anchor.top - panel.height - GAP;
  else top = align === "end" ? anchor.bottom - panel.height : anchor.top;

  if (side === "right") left = anchor.right + GAP;
  else if (side === "left") left = anchor.left - panel.width - GAP;
  else left = align === "end" ? anchor.right - panel.width : anchor.left;

  // Keep the panel inside the viewport.
  left = Math.min(Math.max(MARGIN, left), window.innerWidth - panel.width - MARGIN);
  top = Math.min(Math.max(MARGIN, top), window.innerHeight - panel.height - MARGIN);
  return { top, left };
};

/**
 * Floating panel anchored to an element. With `mobileSheet` it becomes a
 * bottom sheet on phones, which is far easier to use with a thumb.
 */
export const Popover = ({
  open,
  anchorEl,
  onClose,
  placement = "bottom-end",
  mobileSheet = true,
  className,
  children,
}) => {
  const panelRef = useRef(null);
  const isPhone = useMediaQuery("(max-width: 599.95px)");
  const asSheet = mobileSheet && isPhone;
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!open || asSheet || !anchorEl || !panelRef.current) return;
    const compute = () => {
      // Layout size: the opening animation scales the panel and would skew a rect.
      const { offsetWidth: width, offsetHeight: height } = panelRef.current;
      const panel = { width, height };
      setPos(place(anchorEl.getBoundingClientRect(), panel, placement));
    };
    compute();
    window.addEventListener("resize", compute);
    window.addEventListener("scroll", compute, true);
    return () => {
      window.removeEventListener("resize", compute);
      window.removeEventListener("scroll", compute, true);
    };
  }, [open, asSheet, anchorEl, placement, children]);

  useEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[1400]">
      <div
        className={cn("absolute inset-0", asSheet && "animate-fade-in bg-black/50")}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="menu"
        style={asSheet ? undefined : { top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
        className={cn(
          "absolute overflow-hidden border border-line bg-surface shadow-float",
          asSheet
            ? "inset-x-0 bottom-0 max-h-[80dvh] animate-sheet-up rounded-t-3xl border-b-0 pb-[env(safe-area-inset-bottom)]"
            : "animate-pop rounded-2xl",
          className,
        )}
      >
        {asSheet && <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-line" />}
        {children}
      </div>
    </div>,
    document.body,
  );
};

const MenuContext = createContext({ close: () => {} });

export const Menu = ({ open, anchorEl, onClose, placement, children, className }) => (
  <Popover
    open={open}
    anchorEl={anchorEl}
    onClose={onClose}
    placement={placement}
    className={cn("min-w-[220px]", className)}
  >
    <MenuContext.Provider value={{ close: onClose }}>
      <div className="p-1.5">{children}</div>
    </MenuContext.Provider>
  </Popover>
);

export const MenuItem = ({ icon, children, onClick, danger, selected, disabled, keepOpen }) => {
  const { close } = useContext(MenuContext);
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={(e) => {
        onClick?.(e);
        if (!keepOpen) close?.();
      }}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition",
        "disabled:opacity-40",
        danger ? "text-danger hover:bg-danger/10" : "text-ink hover:bg-elevated",
        selected && "bg-accent/10 text-accent",
      )}
    >
      {icon && <span className="grid w-5 place-items-center opacity-80">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </button>
  );
};

export const MenuDivider = () => <div className="my-1.5 h-px bg-line" />;

export default Popover;
