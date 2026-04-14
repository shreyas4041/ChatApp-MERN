import api from "../../api";
import {
  REGISTER_SUCCESS,
  REGISTER_FAIL,
  LOGIN_SUCCESS,
  LOGIN_FAIL,
  USER_LOADED,
  AUTH_ERROR,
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
    dispatch({
      type: AUTH_ERROR,
      payload: err.response?.data?.message || err.message,
    });
    // Removed error toast; handle in UI if needed
  }
};

// Register User
export const register =
  ({ firstName, lastName, username, email, password, gender }) =>
  async (dispatch) => {
    dispatch({ type: SET_LOADING_AUTH });
    const body = JSON.stringify({ firstName, lastName, username, email, password, gender });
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

// Login User
export const login =
  ({ email, password }) =>
  async (dispatch) => {
    dispatch({ type: CLEAR_AUTH_ERROR });
    dispatch({ type: SET_LOADING_AUTH });
    const body = JSON.stringify({ email, password });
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

// Logout
export const logout = () => (dispatch) => {
  dispatch(clearChatOnLogout());
  dispatch({ type: LOGOUT });
  toast.info("You have been logged out.", {
    position: "top-right",
  });
};
