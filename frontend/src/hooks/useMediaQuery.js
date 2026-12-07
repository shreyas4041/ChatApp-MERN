import { useEffect, useState } from "react";

// Breakpoints mirror tailwind.config.js.
export const BREAKPOINTS = { sm: 600, md: 900, lg: 1200, xl: 1536 };

const getMatch = (query) =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia(query).matches
    : false;

// useMediaQuery("(min-width: 900px)") -> boolean, updates on resize.
export default function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => getMatch(query));

  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

// Convenience hook: { isPhone, isTablet, isDesktop, isWide }
export const useBreakpoints = () => {
  const isSm = useMediaQuery(`(min-width: ${BREAKPOINTS.sm}px)`);
  const isMd = useMediaQuery(`(min-width: ${BREAKPOINTS.md}px)`);
  const isLg = useMediaQuery(`(min-width: ${BREAKPOINTS.lg}px)`);
  return {
    isPhone: !isSm, // < 600
    isSm, // >= 600
    isSplit: isMd, // >= 900: list + chat side by side, rail navigation
    isWide: isLg, // >= 1200: info panel docks
  };
};
