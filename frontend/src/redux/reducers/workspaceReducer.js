import {
  BROWSE_CHANNELS_SUCCESS,
  HUDDLE_UPDATED,
  LOGOUT,
  SELECT_WORKSPACE,
  WORKSPACE_REMOVED,
  WORKSPACE_SAVED,
  WORKSPACES_SUCCESS,
} from "../types";

const KEY = "vynora_workspace";
const read = () => {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
};
const remember = (id) => {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
  return id;
};

const initialState = {
  list: [],
  activeId: read(), // null = "Home": direct messages, groups and open channels
  browse: [],
  huddles: {}, // conversationId -> { code, participantCount }
};

export default function workspaceReducer(state = initialState, { type, payload }) {
  switch (type) {
    case WORKSPACES_SUCCESS: {
      // Keep member lists already loaded for a workspace.
      const list = payload.map((w) => ({ ...state.list.find((o) => o._id === w._id), ...w }));
      const activeId = list.some((w) => w._id === state.activeId) ? state.activeId : remember(null);
      return { ...state, list, activeId };
    }
    case WORKSPACE_SAVED: {
      const exists = state.list.some((w) => w._id === payload._id);
      const list = exists
        ? state.list.map((w) => (w._id === payload._id ? { ...w, ...payload } : w))
        : [...state.list, payload];
      return { ...state, list, activeId: exists ? state.activeId : remember(payload._id) };
    }
    case WORKSPACE_REMOVED:
      return {
        ...state,
        list: state.list.filter((w) => w._id !== payload),
        activeId: state.activeId === payload ? remember(null) : state.activeId,
      };
    case SELECT_WORKSPACE:
      return { ...state, activeId: remember(payload), browse: [] };
    case BROWSE_CHANNELS_SUCCESS:
      return { ...state, browse: payload };
    case HUDDLE_UPDATED:
      return { ...state, huddles: { ...state.huddles, [payload.conversationId]: payload } };
    case LOGOUT:
      remember(null);
      return { ...initialState, activeId: null };
    default:
      return state;
  }
}
