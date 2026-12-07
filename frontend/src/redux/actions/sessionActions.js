import { toast } from "react-toastify";
import api from "../../api";
import {
  FETCH_SESSIONS_REQUEST,
  FETCH_SESSIONS_SUCCESS,
  SESSION_REVOKED_SUCCESS,
  OTHER_SESSIONS_REVOKED_SUCCESS,
  SESSION_ACTION_FAIL,
} from "../types";

// List every device this account is logged in on.
export const fetchSessions = () => async (dispatch) => {
  dispatch({ type: FETCH_SESSIONS_REQUEST });
  try {
    const res = await api.get("/auth/sessions");
    dispatch({ type: FETCH_SESSIONS_SUCCESS, payload: res.data });
  } catch (err) {
    dispatch({
      type: SESSION_ACTION_FAIL,
      payload: err.response?.data?.message || err.message,
    });
  }
};

// Log out of one other device.
export const revokeSession = (sessionId) => async (dispatch) => {
  try {
    await api.delete(`/auth/sessions/${sessionId}`);
    dispatch({ type: SESSION_REVOKED_SUCCESS, payload: { sessionId } });
    toast.success("Device logged out.");
  } catch (err) {
    const message = err.response?.data?.message || err.message;
    dispatch({ type: SESSION_ACTION_FAIL, payload: message });
    toast.error(message);
  }
};

// Log out of every device except this one.
export const revokeOtherSessions = () => async (dispatch) => {
  try {
    const res = await api.delete("/auth/sessions/others");
    dispatch({ type: OTHER_SESSIONS_REVOKED_SUCCESS });
    toast.success(
      res.data.count > 0
        ? `Logged out of ${res.data.count} other device${res.data.count === 1 ? "" : "s"}.`
        : "There are no other devices.",
    );
  } catch (err) {
    const message = err.response?.data?.message || err.message;
    dispatch({ type: SESSION_ACTION_FAIL, payload: message });
    toast.error(message);
  }
};
