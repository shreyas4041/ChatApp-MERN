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
  FETCH_SENT_REQUESTS_SUCCESS,
  FETCH_FRIENDS_FAIL,
  REMOVE_FRIEND_LOCALLY,
} from "../types";
import { fetchConversations } from "./chatActions";
import { toast } from "react-toastify";

const errorOf = (err) => err.response?.data?.message || err.message;

// Reload both request lists (after any change, successful or not).
const refreshRequests = (dispatch) => {
  dispatch(fetchPendingRequests());
  dispatch(fetchSentRequests());
};

// Send a friend request
export const sendFriendRequest = (receiverId) => async (dispatch) => {
  try {
    const res = await api.post("/friend-requests", { receiverId });
    dispatch({ type: SEND_FRIEND_REQUEST_SUCCESS, payload: res.data });
    toast.success("Friend request sent.");
  } catch (err) {
    dispatch({ type: SEND_FRIEND_REQUEST_FAIL, payload: errorOf(err) });
    toast.error(errorOf(err));
  }
  refreshRequests(dispatch);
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

// Requests I sent that are still waiting
export const fetchSentRequests = () => async (dispatch) => {
  try {
    const res = await api.get("/friend-requests/sent");
    dispatch({ type: FETCH_SENT_REQUESTS_SUCCESS, payload: res.data });
  } catch (err) {
    dispatch({ type: FETCH_PENDING_REQUESTS_FAIL, payload: errorOf(err) });
  }
};

// Accept a friend request
export const acceptFriendRequest = (requestId) => async (dispatch) => {
  try {
    await api.put(`/friend-requests/${requestId}/accept`);
    dispatch({ type: ACCEPT_FRIEND_REQUEST_SUCCESS, payload: { requestId } });
    dispatch(fetchFriends());
    dispatch(fetchConversations());
    toast.success("You're now friends!");
  } catch (err) {
    dispatch({ type: ACCEPT_FRIEND_REQUEST_FAIL, payload: errorOf(err) });
    toast.error(errorOf(err));
  }
  refreshRequests(dispatch);
};

// Decline (a request I received) or cancel (one I sent): same endpoint.
const closeFriendRequest = (requestId, message) => async (dispatch) => {
  try {
    await api.put(`/friend-requests/${requestId}/decline`);
    dispatch({ type: DECLINE_FRIEND_REQUEST_SUCCESS, payload: { requestId } });
    toast.info(message);
  } catch (err) {
    dispatch({ type: DECLINE_FRIEND_REQUEST_FAIL, payload: errorOf(err) });
    toast.error(errorOf(err));
  }
  refreshRequests(dispatch);
};

export const declineFriendRequest = (requestId) =>
  closeFriendRequest(requestId, "Friend request declined.");

export const cancelFriendRequest = (requestId) =>
  closeFriendRequest(requestId, "Friend request cancelled.");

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
    await api.delete(`/friend-requests/friends/${friendId}`);
    dispatch({
      type: REMOVE_FRIEND_LOCALLY,
      payload: friendId,
    });
    dispatch(fetchFriends());
    dispatch(fetchConversations());
    toast.success("Friend removed.");
  } catch (err) {
    console.error("Error unfriending user:", err);
    const errorMessage = err.response?.data?.message || err.message;
    toast.error(errorMessage);
  }
};
