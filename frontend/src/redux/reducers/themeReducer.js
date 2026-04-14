import { TOGGLE_THEME } from "../types";

const initialState = {
  mode: localStorage.getItem("themeMode") || "light",
};

export default function themeReducer(state = initialState, action) {
  const { type } = action;
  switch (type) {
    case TOGGLE_THEME:
      return {
        ...state,
        mode: state.mode === "light" ? "dark" : "light",
      };
    default:
      return state;
  }
}
