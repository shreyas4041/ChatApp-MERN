import {
  GET_USERS_SUCCESS,
  GET_USERS_FAIL,
  UPDATE_USER_STATUS,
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
  USER_LOADED,
  LOGOUT,
  SET_BLOCKED_BY_USER,
  USER_STATUS_TEXT_UPDATED,
  FETCH_SENT_REQUESTS_SUCCESS,
  FETCH_BLOCKED_USERS_SUCCESS,
  SEARCH_PEOPLE_REQUEST,
  SEARCH_PEOPLE_SUCCESS,
  SEARCH_PEOPLE_FAIL,
  CLEAR_PEOPLE_SEARCH,
  SUGGESTIONS_SUCCESS,
} from "../types";

const initialState = {
  users: [], // All users for search/discovery
  friends: [], // Logged-in user's friends
  pendingRequests: [], // requests I received
  suggestions: [], // people you may know
  sentRequests: [], // requests I sent, still waiting
  blockedProfiles: [],
  search: { keyword: "", results: [], loading: false },
  loading: true,
  loadingFriends: true,
  loadingRequests: true,

  profileLoading: false,
  profileError: null,

  error: null,
  blockedUsers: [], // users I blocked
  blockedByUsers: [], // users who blocked me
};

export default function userReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case USER_LOADED:
      // /auth/me carries the persisted block lists; without this they were
      // lost on every page reload.
      return {
        ...state,
        blockedUsers: (payload.blockedUsers || []).map(String),
        blockedByUsers: (payload.blockedByUsers || []).map(String),
      };
    case LOGOUT:
      return { ...initialState };
    case SET_BLOCKED_BY_USER:
      return {
        ...state,
        blockedByUsers: payload.blocked
          ? [...new Set([...state.blockedByUsers, payload.userId])]
          : state.blockedByUsers.filter((id) => id !== payload.userId),
      };
    case USER_STATUS_TEXT_UPDATED: {
      const applyStatus = (user) =>
        user._id === payload.userId ? { ...user, status: payload.status } : user;
      return {
        ...state,
        users: state.users.map(applyStatus),
        friends: state.friends.map(applyStatus),
      };
    }
    case FETCH_SENT_REQUESTS_SUCCESS:
      return { ...state, sentRequests: payload };
    case SEARCH_PEOPLE_REQUEST:
      return { ...state, search: { ...state.search, keyword: payload, loading: true } };
    case SEARCH_PEOPLE_SUCCESS:
      // A slow answer for an older keyword is ignored.
      if (payload.keyword !== state.search.keyword) return state;
      return { ...state, search: { ...state.search, results: payload.results, loading: false } };
    case SEARCH_PEOPLE_FAIL:
      return { ...state, search: { ...state.search, loading: false }, error: payload };
    case CLEAR_PEOPLE_SEARCH:
      return { ...state, search: initialState.search };
    case FETCH_BLOCKED_USERS_SUCCESS:
      return {
        ...state,
        blockedProfiles: payload,
        blockedUsers: payload.map((u) => String(u._id)),
      };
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
        search: {
          ...state.search,
          results: state.search.results.map((person) =>
            person._id === payload.userId
              ? { ...person, online: payload.online }
              : person
          ),
        },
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
    case DECLINE_FRIEND_REQUEST_SUCCESS: // declined or cancelled
      return {
        ...state,
        pendingRequests: state.pendingRequests.filter(
          (req) => req._id !== payload.requestId
        ),
        sentRequests: state.sentRequests.filter(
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
        blockedUsers: [...new Set([...state.blockedUsers, action.payload.userId])],
      };
    case UNBLOCK_USER_SUCCESS:
      return {
        ...state,
        blockedUsers: state.blockedUsers.filter(
          (id) => id !== action.payload.userId
        ),
        blockedProfiles: state.blockedProfiles.filter(
          (u) => u._id !== action.payload.userId
        ),
      };
    case USER_ACTION_FAIL:
      return {
        ...state,
        error: action.payload,
      };
    case SUGGESTIONS_SUCCESS:
      return { ...state, suggestions: payload };
    default:
      return state;
  }
}
