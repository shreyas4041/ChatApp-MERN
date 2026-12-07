import { toast } from "react-toastify";
import api from "../../api";
import {
  CALL_HISTORY_REQUEST,
  FETCH_CALL_HISTORY_SUCCESS,
  FETCH_CALL_HISTORY_FAIL,
  REMOVE_CALL_HISTORY_ENTRY,
  CLEAR_CALL_HISTORY_SUCCESS,
  CALL_UNSEEN_COUNT,
} from "../types";

const PAGE_SIZE = 30;

// filter: "all" | "missed". `before` (ISO date) loads the next page.
export const fetchCallHistory =
  (filter = "all", before = null) =>
  async (dispatch) => {
    dispatch({ type: CALL_HISTORY_REQUEST, payload: { append: Boolean(before) } });
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (filter === "missed") params.set("filter", "missed");
      if (before) params.set("before", before);

      const res = await api.get(`/calls?${params.toString()}`);
      dispatch({
        type: FETCH_CALL_HISTORY_SUCCESS,
        payload: res.data,
        meta: { append: Boolean(before), filter, hasMore: res.data.length === PAGE_SIZE },
      });
    } catch (err) {
      dispatch({
        type: FETCH_CALL_HISTORY_FAIL,
        payload: err.response?.data?.message || err.message,
      });
    }
  };

// Badge on the Calls tab.
export const fetchUnseenMissedCount = () => async (dispatch) => {
  try {
    const res = await api.get("/calls/unseen-count");
    dispatch({ type: CALL_UNSEEN_COUNT, payload: res.data.count });
  } catch (e) {
    // a missing badge is not worth an error message
  }
};

export const markCallsSeen = () => async (dispatch) => {
  try {
    await api.post("/calls/seen");
    dispatch({ type: CALL_UNSEEN_COUNT, payload: 0 });
  } catch (e) {
    // ignore
  }
};

export const deleteCallLog = (callId) => async (dispatch) => {
  try {
    await api.delete(`/calls/${callId}`);
    dispatch({ type: REMOVE_CALL_HISTORY_ENTRY, payload: { callId } });
  } catch (err) {
    toast.error(err.response?.data?.message || err.message);
  }
};

export const clearCallHistory = () => async (dispatch) => {
  try {
    await api.delete("/calls");
    dispatch({ type: CLEAR_CALL_HISTORY_SUCCESS });
    toast.success("Call history cleared.");
  } catch (err) {
    toast.error(err.response?.data?.message || err.message);
  }
};
