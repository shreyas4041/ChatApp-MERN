import {
  GET_USERS_SUCCESS,
  GET_USERS_FAIL,
  UPDATE_USER_STATUS,
  SEND_FRIEND_REQUEST_SUCCESS,
  SEND_FRIEND_REQUEST_FAIL,
  FETCH_PENDING_REQUESTS_SUCCESS,
  FETCH_PENDING_REQUESTS_FAIL,
  ACCEPT_FRIEND_REQUEST_SUCCESS,
  ACCEPT_FRIEND_REQUEST_FAIL,
  DECLINE_FRIEND_REQUEST_SUCCESS,
  DECLINE_FRIEND_REQUEST_FAIL,
  FETCH_FRIENDS_SUCCESS,
  FETCH_FRIENDS_FAIL,
  REMOVE_FRIEND_LOCALLY,
  USER_UPDATE_PROFILE_REQUEST,
  USER_UPDATE_PROFILE_SUCCESS,
  USER_UPDATE_PROFILE_FAIL,
  BLOCK_USER_SUCCESS,
  UNBLOCK_USER_SUCCESS,
  USER_ACTION_FAIL,
} from "../types";

const initialState = {
  users: [], // All users for search/discovery
  friends: [], // Logged-in user's friends
  pendingRequests: [],
  loading: true,
  loadingFriends: true,
  loadingRequests: true,

  profileLoading: false,
  profileError: null,

  error: null,
  blockedUsers: [],
};

export default function userReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case GET_USERS_SUCCESS:
      return { ...state, users: payload, loading: false, error: null };
    case FETCH_FRIENDS_SUCCESS:
      const newUsersMap = new Map(state.users.map((u) => [u._id, u]));
      payload.forEach((user) => {
        const existingUser = newUsersMap.get(user._id);
        newUsersMap.set(user._id, { ...existingUser, ...user }); // Merge, new data overwrites
      });
      return {
        ...state,
        users: Array.from(newUsersMap.values()),
        friends: type === FETCH_FRIENDS_SUCCESS ? payload : state.friends, // Update friends specifically if it's fetchFriends
      };
    // return { ...state, friends: payload, loadingFriends: false, error: null };
    case FETCH_PENDING_REQUESTS_SUCCESS:
      return {
        ...state,
        pendingRequests: payload,
        loadingRequests: false,
        error: null,
      };

    case UPDATE_USER_STATUS:
      // Update in both users and friends list
      return {
        ...state,
        users: state.users.map((user) =>
          user._id === payload.userId
            ? { ...user, online: payload.online, lastSeen: payload.lastSeen }
            : user
        ),
        friends: state.friends.map((friend) =>
          friend._id === payload.userId
            ? { ...friend, online: payload.online, lastSeen: payload.lastSeen }
            : friend
        ),
      };
    case ACCEPT_FRIEND_REQUEST_SUCCESS: // payload could be the accepted request or just a success message
      // We need to refresh friends and pending requests
      return {
        ...state,
        pendingRequests: state.pendingRequests.filter(
          (req) => req._id !== payload.requestId
        ), // payload should contain accepted requestId
        // friends list will be updated by a separate fetch or by adding payload.newFriend
        loadingFriends: true, // Trigger a re-fetch or update based on payload
      };
    case DECLINE_FRIEND_REQUEST_SUCCESS: // payload is declined requestId
      return {
        ...state,
        pendingRequests: state.pendingRequests.filter(
          (req) => req._id !== payload.requestId
        ),
      };
    case REMOVE_FRIEND_LOCALLY: // payload is friendId to remove
      return {
        ...state,
        friends: state.friends.filter((friend) => friend._id !== payload),
      };
    case GET_USERS_FAIL:
    case FETCH_FRIENDS_FAIL:
    case SEND_FRIEND_REQUEST_FAIL:
    case FETCH_PENDING_REQUESTS_FAIL:
    case ACCEPT_FRIEND_REQUEST_FAIL:
    case DECLINE_FRIEND_REQUEST_FAIL:
      return {
        ...state,
        loading: false,
        loadingFriends: false,
        loadingRequests: false,
        error: payload,
      };
    case USER_UPDATE_PROFILE_REQUEST:
      return { ...state, profileLoading: true, profileError: null };
    case USER_UPDATE_PROFILE_SUCCESS:
      return {
        ...state,
        profileLoading: false,
        //Merge user update so we update the UI in realtime without page reload
        users: state.users.map((user) =>
          user._id === payload._id ? payload : user
        ),
        friends: state.friends.map((friend) =>
          friend._id === payload._id ? payload : friend
        ),
      };
    case USER_UPDATE_PROFILE_FAIL:
      return { ...state, profileLoading: false, profileError: payload };

    case BLOCK_USER_SUCCESS:
      return {
        ...state,
        blockedUsers: [...state.blockedUsers, action.payload.userId],
      };
    case UNBLOCK_USER_SUCCESS:
      return {
        ...state,
        blockedUsers: state.blockedUsers.filter(
          (id) => id !== action.payload.userId
        ),
      };
    case USER_ACTION_FAIL:
      return {
        ...state,
        error: action.payload,
      };
    default:
      return state;
  }
}
