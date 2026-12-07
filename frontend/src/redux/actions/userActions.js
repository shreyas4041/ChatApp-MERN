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
} from "../types";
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
