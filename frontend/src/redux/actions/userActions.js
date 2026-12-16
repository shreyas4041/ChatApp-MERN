import { toast } from "react-toastify";
import api from "../../api";
import {
  GET_USERS_SUCCESS,
  GET_USERS_FAIL,
  UPDATE_USER_STATUS,
  USER_UPDATE_PROFILE_REQUEST,
  USER_UPDATE_PROFILE_SUCCESS,
  USER_UPDATE_PROFILE_FAIL,
  BLOCK_USER_SUCCESS,
  USER_ACTION_FAIL,
  UNBLOCK_USER_SUCCESS,
  FETCH_BLOCKED_USERS_SUCCESS,
  SEARCH_PEOPLE_REQUEST,
  SEARCH_PEOPLE_SUCCESS,
  SEARCH_PEOPLE_FAIL,
  USER_PRIVACY_UPDATED,
  USER_PREFERENCES_UPDATED,
  SUGGESTIONS_SUCCESS,
  LOGOUT,
} from "../types";
import { attempt } from "./request";
import { saveBlob } from "../../utils/chat";
import { fetchConversations } from "./chatActions";

export const getAllUsers =
  (keyword = "") =>
  async (dispatch) => {
    try {
      const endpoint = keyword
        ? `/users?search=${encodeURIComponent(keyword)}`
        : "/users";
      const res = await api.get(endpoint);
      dispatch({
        type: GET_USERS_SUCCESS,
        payload: res.data,
      });
    } catch (err) {
      dispatch({
        type: GET_USERS_FAIL,
        payload: err.response?.data?.message || err.message,
      });
      // Removed error toast
    }
  };

// "Find people" search. Kept apart from `users`, which also tracks presence.
export const searchPeople = (keyword) => async (dispatch) => {
  dispatch({ type: SEARCH_PEOPLE_REQUEST, payload: keyword });
  try {
    const res = await api.get(`/users?search=${encodeURIComponent(keyword)}`);
    dispatch({ type: SEARCH_PEOPLE_SUCCESS, payload: { keyword, results: res.data } });
  } catch (err) {
    dispatch({
      type: SEARCH_PEOPLE_FAIL,
      payload: err.response?.data?.message || err.message,
    });
  }
};

export const fetchBlockedUsers = () => async (dispatch) => {
  try {
    const res = await api.get("/users/blocked");
    dispatch({ type: FETCH_BLOCKED_USERS_SUCCESS, payload: res.data });
  } catch (err) {
    dispatch({
      type: USER_ACTION_FAIL,
      payload: err.response?.data?.message || err.message,
    });
  }
};

export const updateUserStatus = (statusData) => (dispatch) => {
  dispatch({
    type: UPDATE_USER_STATUS,
    payload: statusData, // { userId, online, lastSeen }
  });
};

export const updateUserProfile = (profileData) => async (dispatch) => {
  dispatch({ type: USER_UPDATE_PROFILE_REQUEST });
  try {
    // No manual Content-Type: the browser must add the multipart boundary.
    const res = await api.put("/users/profile", profileData);
    dispatch({
      type: USER_UPDATE_PROFILE_SUCCESS,
      payload: res.data,
    });
    toast.success("Profile updated successfully!", {
      position: "top-right",
    });
    return true;
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: USER_UPDATE_PROFILE_FAIL,
      payload: errorMessage,
    });
    toast.error(errorMessage);
    return false;
  }
};

export const blockUser = (userIdToBlock) => async (dispatch) => {
  try {
    await api.post("/users/block", { userIdToBlock });
    dispatch({
      type: BLOCK_USER_SUCCESS,
      payload: { userId: userIdToBlock },
    });
    dispatch(fetchConversations());
    dispatch(fetchBlockedUsers());
    toast.success("User blocked successfully!", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: USER_ACTION_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

export const unblockUser = (userIdToUnblock) => async (dispatch) => {
  try {
    await api.post("/users/unblock", { userIdToUnblock });
    dispatch({
      type: UNBLOCK_USER_SUCCESS,
      payload: { userId: userIdToUnblock },
    });
    dispatch(fetchConversations());
    toast.success("User unblocked successfully!", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: USER_ACTION_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

export const updatePrivacySettings = (privacy) => async (dispatch) => {
  try {
    const res = await api.put("/users/privacy", privacy);
    dispatch({ type: USER_PRIVACY_UPDATED, payload: res.data.privacy });
    toast.success("Privacy settings saved.");
    return res.data.privacy;
  } catch (err) {
    toast.error(err.response?.data?.message || "Could not update privacy settings.");
    return null;
  }
};

export const updateStatusMessage = (status) => async (dispatch) => {
  const data = await attempt(async () => (await api.put("/users/status", status)).data, "Could not save your status.");
  if (!data) return false;
  dispatch({ type: USER_PREFERENCES_UPDATED, payload: { status: data.status } });
  toast.success(status.text || status.emoji ? "Status saved." : "Status cleared.");
  return true;
};

export const updateChatPreferences = (preferences) => async (dispatch) => {
  const data = await attempt(async () => (await api.put("/users/preferences", preferences)).data);
  if (data) dispatch({ type: USER_PREFERENCES_UPDATED, payload: data });
  return data;
};

export const fetchSuggestions = () => async (dispatch) => {
  try {
    const { data } = await api.get("/users/suggestions");
    dispatch({ type: SUGGESTIONS_SUCCESS, payload: data });
  } catch {
    /* the section is simply hidden */
  }
};

export const exportMyData = () => async () => {
  const blob = await attempt(
    async () => (await api.get("/users/me/export", { responseType: "blob" })).data,
    "Could not download your data.",
  );
  if (blob) saveBlob(blob, "vynora-my-data.json");
};

export const deleteMyAccount = (password) => async (dispatch) => {
  const data = await attempt(
    async () => (await api.delete("/users/me", { data: { password } })).data,
    "Could not delete your account.",
  );
  if (!data) return false;
  dispatch({ type: LOGOUT });
  toast.success("Your account has been deleted.");
  return true;
};

export const submitReport = (payload) => async () => {
  const { data } = await api.post("/reports", payload);
  return data;
};

export const searchUsersByQuery = (query) => async () => {
  const { data } = await api.get(`/users/search?query=${encodeURIComponent(query)}`);
  return Array.isArray(data) ? data : [];
};

export const findUserByUsername = (username) => async () => {
  const { data } = await api.get(`/users?search=${encodeURIComponent(username)}`);
  return Array.isArray(data) ? data : [];
};
