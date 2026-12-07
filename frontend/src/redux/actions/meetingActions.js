import { toast } from "react-toastify";
import api from "../../api";
import {
  FETCH_MEETINGS_REQUEST,
  FETCH_MEETINGS_SUCCESS,
  CREATE_MEETING_SUCCESS,
  MEETING_REMOVED,
  MEETING_ACTION_FAIL,
} from "../types";

const errorOf = (err) => err.response?.data?.message || err.message;

// scope: "upcoming" | "past"
export const fetchMeetings =
  (scope = "upcoming") =>
  async (dispatch) => {
    dispatch({ type: FETCH_MEETINGS_REQUEST });
    try {
      const res = await api.get(`/meetings?scope=${scope}`);
      dispatch({ type: FETCH_MEETINGS_SUCCESS, payload: res.data, meta: { scope } });
    } catch (err) {
      dispatch({ type: MEETING_ACTION_FAIL, payload: errorOf(err) });
    }
  };

// data: { title?, scheduledFor? (ISO), inviteeIds? }. Resolves to the meeting
// (or null when it failed) so the caller can navigate / show the link.
export const createMeeting = (data) => async (dispatch) => {
  try {
    const res = await api.post("/meetings", data);
    dispatch({ type: CREATE_MEETING_SUCCESS, payload: res.data });
    return res.data;
  } catch (err) {
    dispatch({ type: MEETING_ACTION_FAIL, payload: errorOf(err) });
    toast.error(errorOf(err));
    return null;
  }
};

// Looks a meeting up by its code (used by "Join with code" and the lobby).
export const getMeetingByCode = (code) => async () => {
  try {
    const res = await api.get(`/meetings/${encodeURIComponent(code)}`);
    return { meeting: res.data };
  } catch (err) {
    return { error: errorOf(err) };
  }
};

// Host cancels a meeting that has not happened yet.
export const cancelMeeting = (code) => async (dispatch) => {
  try {
    await api.delete(`/meetings/${code}`);
    dispatch({ type: MEETING_REMOVED, payload: { code } });
    toast.success("Meeting cancelled.");
    return true;
  } catch (err) {
    toast.error(errorOf(err));
    return false;
  }
};

// Host ends a live meeting for everyone.
export const endMeeting = (code) => async (dispatch) => {
  try {
    await api.post(`/meetings/${code}/end`);
    dispatch({ type: MEETING_REMOVED, payload: { code } });
    return true;
  } catch (err) {
    toast.error(errorOf(err));
    return false;
  }
};

// Who joined, and for how long.
export const fetchAttendance = (code) => async () => {
  try {
    const res = await api.get(`/meetings/${encodeURIComponent(code)}/attendance`);
    return res.data;
  } catch (err) {
    toast.error(errorOf(err));
    return null;
  }
};
