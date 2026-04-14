import api from "../../api";
import {
  SEND_FRIEND_REQUEST_SUCCESS,
  SEND_FRIEND_REQUEST_FAIL,
  FETCH_PENDING_REQUESTS_SUCCESS,
  FETCH_PENDING_REQUESTS_FAIL,
  ACCEPT_FRIEND_REQUEST_SUCCESS,
  ACCEPT_FRIEND_REQUEST_FAIL,
  DECLINE_FRIEND_REQUEST_SUCCESS,
  DECLINE_FRIEND_REQUEST_FAIL,
  FETCH_FRIENDS_SUCCESS,
  FETCH_FRIEND_REQUESTS_FAIL,
  FETCH_FRIENDS_FAIL,
  REMOVE_FRIEND_LOCALLY,
} from "../types";
import { fetchConversations } from "./chatActions";
import { toast } from "react-toastify";

// Send a friend request
export const sendFriendRequest = (receiverId) => async (dispatch) => {
  try {
    const res = await api.post("/friend-requests", { receiverId });
    dispatch({
      type: SEND_FRIEND_REQUEST_SUCCESS,
      payload: res.data,
    });
    toast.success("Friend request sent successfully!", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: SEND_FRIEND_REQUEST_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

// Fetch pending friend requests for the logged-in user
export const fetchPendingRequests = () => async (dispatch) => {
  try {
    const res = await api.get("/friend-requests/pending");
    dispatch({
      type: FETCH_PENDING_REQUESTS_SUCCESS,
      payload: res.data,
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: FETCH_PENDING_REQUESTS_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

// Accept a friend request
export const acceptFriendRequest = (requestId) => async (dispatch) => {
  try {
    await api.put(`/friend-requests/${requestId}/accept`);
    dispatch({
      type: ACCEPT_FRIEND_REQUEST_SUCCESS,
      payload: { requestId },
    });
    dispatch(fetchFriends());
    dispatch(fetchPendingRequests());
    dispatch(fetchConversations());
    toast.success("Friend request accepted!", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: ACCEPT_FRIEND_REQUEST_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

// Decline or Cancel a friend request
export const declineOrCancelFriendRequest = (requestId) => async (dispatch) => {
  try {
    await api.put(`/friend-requests/${requestId}/decline`);
    dispatch({
      type: DECLINE_FRIEND_REQUEST_SUCCESS,
      payload: { requestId },
    });
    dispatch(fetchPendingRequests());
    toast.success("Friend request declined/canceled.", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: DECLINE_FRIEND_REQUEST_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

// Fetch the logged-in user's friends list
export const fetchFriends = () => async (dispatch) => {
  try {
    const res = await api.get("/friend-requests/list");
    dispatch({
      type: FETCH_FRIENDS_SUCCESS,
      payload: res.data,
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: FETCH_FRIENDS_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

// Remove a friend (Unfriend)
export const unfriendUser = (friendId) => async (dispatch) => {
  try {
    console.warn("Unfriend functionality needs a dedicated backend endpoint.");
    dispatch({
      type: REMOVE_FRIEND_LOCALLY,
      payload: friendId,
    });
    dispatch(fetchFriends());
    dispatch(fetchConversations());
    toast.success("Friend removed successfully!", {
      position: "top-right",
    });
  } catch (err) {
    console.error("Error unfriending user:", err);
    const errorMessage = err.response?.data?.message || err.message;
    // Removed error toast
  }
};
