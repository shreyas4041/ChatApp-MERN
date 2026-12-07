import { TOGGLE_THEME, SET_THEME, SET_ACCENT } from "../types";

const persist = (preference) => {
  try {
    localStorage.setItem("themePreference", preference);
  } catch (e) {
    // ignore: preference just won't survive a reload
  }
};

// Quick light <-> dark switch (the header/rail button).
export const toggleTheme = () => (dispatch, getState) => {
  const nextMode = getState().theme.mode === "light" ? "dark" : "light";
  persist(nextMode);
  dispatch({ type: TOGGLE_THEME });
};

// Explicit choice: "light" | "dark" | "system".
export const setTheme = (preference) => (dispatch) => {
  persist(preference);
  dispatch({ type: SET_THEME, payload: preference });
};

// Highlight colour: "emerald" | "violet" | "sky" | "rose" | "amber".
export const setAccent = (accent) => (dispatch) => {
  try {
    localStorage.setItem("themeAccent", accent);
  } catch (e) {
    // ignore
  }
  dispatch({ type: SET_ACCENT, payload: accent });
};

// Re-resolves "system" when the OS switches between light and dark.
export const syncSystemTheme = () => (dispatch, getState) => {
  if (getState().theme.preference === "system") {
    dispatch({ type: SET_THEME, payload: "system" });
  }
};
