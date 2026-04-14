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
} from "../types";
import { fetchConversations } from "./chatActions";

export const getAllUsers =
  (keyword = "") =>
  async (dispatch) => {
    try {
      const endpoint = keyword ? `/users?search=${keyword}` : "/users";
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

export const updateUserStatus = (statusData) => (dispatch) => {
  dispatch({
    type: UPDATE_USER_STATUS,
    payload: statusData, // { userId, online, lastSeen }
  });
};

export const updateUserProfile = (profileData) => async (dispatch) => {
  dispatch({ type: USER_UPDATE_PROFILE_REQUEST });
  try {
    const config = {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    };
    const res = await api.put("/users/profile", profileData, config);
    dispatch({
      type: USER_UPDATE_PROFILE_SUCCESS,
      payload: res.data,
    });
    toast.success("Profile updated successfully!", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: USER_UPDATE_PROFILE_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

export const blockUser = (userIdToBlock) => async (dispatch) => {
  try {
    const res = await api.post("/users/block", { userIdToBlock });
    dispatch({
      type: BLOCK_USER_SUCCESS,
      payload: { userId: userIdToBlock },
    });
    dispatch(fetchConversations());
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
    const res = await api.post("/users/unblock", { userIdToUnblock });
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
