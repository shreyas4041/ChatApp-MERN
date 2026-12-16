import api from "../../api";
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
} from "../types";
import { clearChatOnLogout } from "./chatActions";
import { toast } from "react-toastify";

// Load User
export const loadUser = () => async (dispatch) => {
  dispatch({ type: SET_LOADING_AUTH });
  try {
    const res = await api.get("/auth/me");
    dispatch({
      type: USER_LOADED,
      payload: res.data,
    });
  } catch (err) {
    const status = err.response?.status;
    const message = err.response?.data?.message || err.message;
    // Only a rejected token ends the session. Network errors / 5xx keep it.
    dispatch({
      type: status === 401 || status === 403 ? AUTH_ERROR : AUTH_LOAD_FAILED_TEMPORARILY,
      payload: message,
    });
  }
};

// Register User
export const register =
  ({ firstName, lastName, username, email, phone, password, gender }) =>
  async (dispatch) => {
    dispatch({ type: SET_LOADING_AUTH });
    const body = JSON.stringify({
      firstName,
      lastName,
      username,
      email,
      phone: phone || undefined,
      password,
      gender,
    });
    try {
      const res = await api.post("/auth/register", body);
      dispatch({
        type: REGISTER_SUCCESS,
        payload: res.data,
      });
      dispatch(loadUser());
      toast.success("Registration successful! Welcome aboard!", {
        position: "top-right",
      });
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message;
      dispatch({
        type: REGISTER_FAIL,
        payload: errorMessage,
      });
      // Removed error toast; handle in UI if needed
    }
  };

// Login with an email address OR a mobile number.
export const login =
  ({ identifier, password }) =>
  async (dispatch) => {
    dispatch({ type: CLEAR_AUTH_ERROR });
    dispatch({ type: SET_LOADING_AUTH });
    const body = JSON.stringify({ identifier, password });
    try {
      const res = await api.post("/auth/login", body);
      dispatch({
        type: LOGIN_SUCCESS,
        payload: res.data,
      });
      dispatch(loadUser());
      toast.success("Login successful! Let’s chat!", {
        position: "top-right",
      });
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message;
      dispatch({
        type: LOGIN_FAIL,
        payload: errorMessage,
      });
      // Removed error toast; handle in UI if needed
    }
  };

// Local sign-out (no server call): used when the server already ended the
// session, e.g. it was revoked from another device or the token expired.
export const forceLogout = (message) => (dispatch) => {
  dispatch(clearChatOnLogout());
  dispatch({ type: LOGOUT });
  if (message) toast.info(message, { position: "top-right" });
};

// Sign out of this device: the server session is deleted too, so the token
// stops working everywhere.
export const logout = () => (dispatch, getState) => {
  const token = getState().auth.token;
  dispatch(forceLogout("You have been logged out."));
  if (token) {
    // Best effort: the local state is already cleared.
    api
      .post("/auth/logout", null, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .catch(() => {});
  }
};

export const requestPasswordReset = (identifier) => async () => {
  const res = await api.post("/auth/forgot-password", { identifier: String(identifier || "").trim() });
  return res.data;
};

export const confirmPasswordReset = (payload) => async () => {
  const res = await api.post("/auth/reset-password", payload);
  return res.data;
};
