import {
  CALL_HISTORY_REQUEST,
  FETCH_CALL_HISTORY_SUCCESS,
  FETCH_CALL_HISTORY_FAIL,
  ADD_CALL_HISTORY_ENTRY,
  REMOVE_CALL_HISTORY_ENTRY,
  CLEAR_CALL_HISTORY_SUCCESS,
  CALL_UNSEEN_COUNT,
  LOGOUT,
} from "../types";

const initialState = {
  calls: [],
  filter: "all",
  loading: false,
  loadingMore: false,
  hasMore: false,
  error: null,
  unseenMissed: 0,
};

const byNewest = (a, b) => new Date(b.startedAt) - new Date(a.startedAt);

export default function callHistoryReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case CALL_HISTORY_REQUEST:
      return payload?.append
        ? { ...state, loadingMore: true }
        : { ...state, loading: true, error: null };

    case FETCH_CALL_HISTORY_SUCCESS: {
      const { append, filter, hasMore } = action.meta;
      const calls = append
        ? [...state.calls, ...payload.filter((c) => !state.calls.some((x) => x._id === c._id))]
        : payload;
      return { ...state, calls, filter, hasMore, loading: false, loadingMore: false, error: null };
    }

    case FETCH_CALL_HISTORY_FAIL:
      return { ...state, loading: false, loadingMore: false, error: payload };

    // Pushed by the server (callLogUpdated) when a call changes state.
    case ADD_CALL_HISTORY_ENTRY: {
      const isMissed = ["missed", "cancelled", "busy"].includes(payload.status);
      // Respect the active filter: the "Missed" tab only lists missed incoming calls.
      if (state.filter === "missed" && !(payload.direction === "incoming" && isMissed)) {
        return state;
      }
      const exists = state.calls.some((c) => c._id === payload._id);
      const calls = exists
        ? state.calls.map((c) => (c._id === payload._id ? payload : c))
        : [payload, ...state.calls];
      return { ...state, calls: calls.sort(byNewest) };
    }

    case REMOVE_CALL_HISTORY_ENTRY:
      return { ...state, calls: state.calls.filter((c) => c._id !== payload.callId) };

    case CLEAR_CALL_HISTORY_SUCCESS:
      return { ...state, calls: [], hasMore: false, unseenMissed: 0 };

    case CALL_UNSEEN_COUNT:
      return { ...state, unseenMissed: payload };

    case LOGOUT:
      return { ...initialState };

    default:
      return state;
  }
}
