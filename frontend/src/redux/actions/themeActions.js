import { TOGGLE_THEME } from "../types";

export const toggleTheme = () => (dispatch, getState) => {
  dispatch({ type: TOGGLE_THEME });
  const newMode = getState().theme.mode === "light" ? "dark" : "light";
  localStorage.setItem("themeMode", newMode);
};
