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

// Download .ics calendar invite for a meeting.
export const downloadMeetingIcs = (code) => async () => {
  try {
    const { data } = await api.get(`/meetings/${encodeURIComponent(code)}/ics`, {
      responseType: "blob",
    });
    const url = URL.createObjectURL(new Blob([data], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `vynora-${code}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    toast.error("Could not download calendar invite.");
    return false;
  }
};

// Fetch SFU/Mesh session capabilities for a meeting room.
export const fetchMeetingSfuToken = (code) => async () => {
  try {
    const { data } = await api.get(`/meetings/${encodeURIComponent(code)}/sfu-token`);
    return data;
  } catch {
    return null;
  }
};

// Vault recordings helpers via Redux thunk.
export const fetchRecordings = () => async () => {
  try {
    const { data } = await api.get("/recordings");
    return Array.isArray(data) ? data : [];
  } catch {
    toast.error("Could not load recordings.");
    return null;
  }
};

export const emailRecordingLink = (id) => async () => {
  try {
    const { data } = await api.post(`/recordings/${id}/email`);
    return data;
  } catch (err) {
    toast.error(errorOf(err) || "Could not send recording email.");
    return null;
  }
};

export const deleteRecording = (id) => async () => {
  try {
    await api.delete(`/recordings/${id}`);
    return true;
  } catch {
    toast.error("Failed to delete recording.");
    return false;
  }
};

export const saveRecordingTranscript = (id, transcript) => async () => {
  try {
    const { data } = await api.put(`/recordings/${id}/transcript`, { transcript });
    return data;
  } catch {
    toast.error("Could not save transcript.");
    return null;
  }
};

export const startOrJoinGroupMeeting = (conversationId, callType = "video") => async () => {
  const { data } = await api.post(`/meetings/group/${conversationId}`, { callType });
  return data;
};

export const postMeetingChatMessage = (code, text) => async () => {
  const { data } = await api.post(`/meetings/${encodeURIComponent(code)}/chat`, { text });
  return data;
};

export const fetchMeetingChats = () => async () => {
  const { data } = await api.get("/meetings/chats");
  return data;
};

export const fetchMeetingChat = (code) => async () => {
  const { data } = await api.get(`/meetings/${encodeURIComponent(code)}/chat`);
  return data;
};

export const fetchActiveGroupMeeting = (conversationId) => async () => {
  const { data } = await api.get(`/meetings/group/${conversationId}/active`);
  return data || null;
};
