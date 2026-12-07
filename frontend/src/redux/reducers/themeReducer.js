import { TOGGLE_THEME, SET_THEME, SET_ACCENT } from "../types";

const PREFERENCES = ["light", "dark", "system"];
export const ACCENTS = ["vynora", "aurora", "emerald", "sky", "rose", "amber"];

export const getSystemMode = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";

export const resolveMode = (preference) =>
  preference === "system" ? getSystemMode() : preference;

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null; // storage unavailable (private mode)
  }
};

// `preference` is what the user chose (light | dark | system).
// `mode` is what is actually rendered (light | dark).
// `accent` is the highlight colour preset.
export const getInitialThemeState = () => {
  const stored = read("themePreference") || read("themeMode");
  const preference = PREFERENCES.includes(stored) ? stored : "system";
  const storedAccent = read("themeAccent");
  return {
    preference,
    mode: resolveMode(preference),
    accent: ACCENTS.includes(storedAccent) ? storedAccent : "vynora",
  };
};

export default function themeReducer(state = getInitialThemeState(), action) {
  const { type, payload } = action;
  switch (type) {
    case TOGGLE_THEME: {
      const next = state.mode === "light" ? "dark" : "light";
      return { ...state, preference: next, mode: next };
    }
    case SET_THEME:
      return { ...state, preference: payload, mode: resolveMode(payload) };
    case SET_ACCENT:
      return { ...state, accent: payload };
    default:
      return state;
  }
}
