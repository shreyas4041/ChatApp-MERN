import {
  REGISTER_SUCCESS,
  REGISTER_FAIL,
  LOGIN_SUCCESS,
  LOGIN_FAIL,
  USER_LOADED,
  AUTH_ERROR,
  AUTH_LOAD_FAILED_TEMPORARILY,
  LOGOUT,
  SET_LOADING_AUTH,
  CLEAR_AUTH_ERROR,
  USER_UPDATE_PROFILE_SUCCESS,
  USER_PRIVACY_UPDATED,
  USER_PREFERENCES_UPDATED,
} from "../types";

const initialState = {
  token: localStorage.getItem("token"),
  isAuthenticated: null,
  loading: true,
  user: null,
  error: null,
};

export default function authReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case SET_LOADING_AUTH:
      return { ...state, loading: true, error: null };

    case USER_LOADED:
      return {
        ...state,
        isAuthenticated: true,
        loading: false,
        user: payload,
        error: null,
      };

    case USER_UPDATE_PROFILE_SUCCESS:
      return {
        ...state,
        user: state.user ? { ...state.user, ...payload } : state.user,
      };

    case USER_PRIVACY_UPDATED:
      return {
        ...state,
        user: state.user ? { ...state.user, privacy: payload } : state.user,
      };

    // Status, chat folders and wallpaper.
    case USER_PREFERENCES_UPDATED:
      return {
        ...state,
        user: state.user ? { ...state.user, ...payload } : state.user,
      };

    case REGISTER_SUCCESS:
    case LOGIN_SUCCESS:
      localStorage.setItem("token", payload.token);
      return {
        ...state,
        token: payload.token,
        isAuthenticated: true,
        loading: false,
        error: null,
      };

    case REGISTER_FAIL:
    case LOGIN_FAIL:
      localStorage.removeItem("token");
      return {
        ...state,
        token: null,
        isAuthenticated: false,
        loading: false,
        user: null,
        error: payload,
      };

    case AUTH_ERROR:
      localStorage.removeItem("token");
      return {
        ...state,
        token: null,
        isAuthenticated: false,
        loading: false,
        user: null,
        error: payload,
      };

    // The server could not be reached (or failed): the token may still be
    // valid, so keep it and let the next page load try again.
    case AUTH_LOAD_FAILED_TEMPORARILY:
      return {
        ...state,
        isAuthenticated: false,
        loading: false,
        user: null,
        error: payload,
      };

    case LOGOUT:
      localStorage.removeItem("token");
      return {
        ...state,
        token: null,
        isAuthenticated: false,
        loading: false,
        user: null,
        error: null,
      };

    case "AUTH_PROCESS_COMPLETE_NO_TOKEN":
      return {
        ...state,
        loading: false,
        isAuthenticated: false,
        token: null,
        user: null,
        error: null,
      };

    case CLEAR_AUTH_ERROR:
      return {
        ...state,
        error: null,
      };

    default:
      return state;
  }
}
