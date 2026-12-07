import {
  FETCH_SESSIONS_REQUEST,
  FETCH_SESSIONS_SUCCESS,
  SESSION_REVOKED_SUCCESS,
  OTHER_SESSIONS_REVOKED_SUCCESS,
  SESSION_ACTION_FAIL,
  LOGOUT,
} from "../types";

const initialState = {
  sessions: [],
  loading: false,
  error: null,
};

export default function sessionReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case FETCH_SESSIONS_REQUEST:
      return { ...state, loading: true, error: null };
    case FETCH_SESSIONS_SUCCESS:
      return { ...state, sessions: payload, loading: false, error: null };
    case SESSION_REVOKED_SUCCESS:
      return {
        ...state,
        sessions: state.sessions.filter((s) => s._id !== payload.sessionId),
      };
    case OTHER_SESSIONS_REVOKED_SUCCESS:
      return { ...state, sessions: state.sessions.filter((s) => s.isCurrent) };
    case SESSION_ACTION_FAIL:
      return { ...state, loading: false, error: payload };
    case LOGOUT:
      return { ...initialState };
    default:
      return state;
  }
}
