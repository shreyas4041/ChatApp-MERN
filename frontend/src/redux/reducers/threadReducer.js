import {
  ACTIVITY_REQUEST,
  ACTIVITY_SUCCESS,
  CLEAR_ACTIVE_CONVERSATION,
  CLOSE_THREAD,
  DELETE_MESSAGE_SUCCESS,
  LOGOUT,
  OPEN_THREAD,
  REMINDER_REMOVED,
  REMINDERS_SUCCESS,
  SET_ACTIVE_CONVERSATION,
  THREAD_LOADED,
  THREAD_REPLY_RECEIVED,
  THREAD_UPDATED,
  UPDATE_MESSAGE_SUCCESS,
  ADD_REACTION_SUCCESS,
  REMOVE_REACTION_SUCCESS,
} from "../types";

const closed = { rootId: null, conversationId: null, root: null, replies: [], loading: false };

const initialState = {
  ...closed,
  activity: { mentions: [], threads: [], loading: false },
  reminders: [],
};

const merge = (current, incoming) => ({
  ...current,
  ...incoming,
  // Never let an unpopulated id replace a populated object.
  sender: typeof incoming.sender === "object" ? incoming.sender : current.sender,
});

export default function threadReducer(state = initialState, { type, payload }) {
  switch (type) {
    case OPEN_THREAD:
      return { ...state, ...closed, ...payload, loading: true };
    case THREAD_LOADED:
      if (payload.root._id !== state.rootId) return state;
      return { ...state, root: payload.root, replies: payload.replies, loading: false };
    case CLOSE_THREAD:
    case CLEAR_ACTIVE_CONVERSATION:
      return { ...state, ...closed };
    case SET_ACTIVE_CONVERSATION:
      return payload?._id === state.conversationId ? state : { ...state, ...closed };

    case THREAD_REPLY_RECEIVED:
      if (payload.rootId !== state.rootId || state.replies.some((r) => r._id === payload.reply._id)) {
        return state;
      }
      return {
        ...state,
        replies: [...state.replies, payload.reply],
        root: state.root && { ...state.root, replyCount: payload.replyCount },
      };
    case THREAD_UPDATED:
      if (payload.rootId !== state.rootId) return state;
      return {
        ...state,
        replies: state.replies.filter((r) => r._id !== payload.deletedId),
        root: state.root && { ...state.root, replyCount: payload.replyCount },
      };

    case UPDATE_MESSAGE_SUCCESS:
    case ADD_REACTION_SUCCESS:
    case REMOVE_REACTION_SUCCESS: {
      const message = payload.message;
      if (state.root?._id === message._id) return { ...state, root: merge(state.root, message) };
      if (!state.replies.some((r) => r._id === message._id)) return state;
      return { ...state, replies: state.replies.map((r) => (r._id === message._id ? merge(r, message) : r)) };
    }
    case DELETE_MESSAGE_SUCCESS:
      if (payload.messageId === state.rootId) return { ...state, ...closed };
      return { ...state, replies: state.replies.filter((r) => r._id !== payload.messageId) };

    case ACTIVITY_REQUEST:
      return { ...state, activity: { ...state.activity, loading: true } };
    case ACTIVITY_SUCCESS:
      return { ...state, activity: { ...payload, loading: false } };
    case REMINDERS_SUCCESS:
      return { ...state, reminders: payload };
    case REMINDER_REMOVED:
      return { ...state, reminders: state.reminders.filter((r) => r._id !== payload) };
    case LOGOUT:
      return initialState;
    default:
      return state;
  }
}
