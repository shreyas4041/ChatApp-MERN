import {
  FETCH_MEETINGS_REQUEST,
  FETCH_MEETINGS_SUCCESS,
  CREATE_MEETING_SUCCESS,
  MEETING_REMOVED,
  MEETING_ACTION_FAIL,
  LOGOUT,
} from "../types";

const initialState = {
  upcoming: [],
  past: [],
  loading: false,
  error: null,
};

const bySchedule = (a, b) =>
  new Date(a.scheduledFor || a.startedAt || 0) - new Date(b.scheduledFor || b.startedAt || 0);

export default function meetingReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case FETCH_MEETINGS_REQUEST:
      return { ...state, loading: true, error: null };

    case FETCH_MEETINGS_SUCCESS:
      return { ...state, [action.meta.scope]: payload, loading: false, error: null };

    case CREATE_MEETING_SUCCESS:
      return { ...state, upcoming: [...state.upcoming, payload].sort(bySchedule) };

    case MEETING_REMOVED:
      return { ...state, upcoming: state.upcoming.filter((m) => m.code !== payload.code) };

    case MEETING_ACTION_FAIL:
      return { ...state, loading: false, error: payload };

    case LOGOUT:
      return { ...initialState };

    default:
      return state;
  }
}
