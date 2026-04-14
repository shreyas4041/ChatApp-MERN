import {
  SET_ACTIVE_CHAT,
  GET_MESSAGES_SUCCESS,
  GET_MESSAGES_FAIL,
  RECEIVE_MESSAGE,
  CLEAR_CHAT_MESSAGES,
  SET_LOADING_MESSAGES,
  FETCH_CONVERSATIONS_SUCCESS,
  FETCH_CONVERSATIONS_FAIL,
  CREATE_CONVERSATION_SUCCESS,
  CREATE_GROUP_SUCCESS,
  CONVERSATION_ACTION_FAIL,
  SET_ACTIVE_CONVERSATION,
  CLEAR_ACTIVE_CONVERSATION,
  UPLOAD_FILE_SUCCESS,
  ADD_TYPING_USER,
  REMOVE_TYPING_USER,
  FORWARD_MESSAGE_SUCCESS,
  SOCKET_GROUP_DETAILS_UPDATED,
  SOCKET_GROUP_MEMBER_CHANGED,
  UPDATE_USER_STATUS,
  SET_LOADING_OLDER_MESSAGES,
  GET_OLDER_MESSAGES_SUCCESS,
  NO_MORE_OLDER_MESSAGES,
  MARK_CONVERSATION_AS_READ_SUCCESS,
  CLEAR_CONVERSATION_MESSAGES_SUCCESS,
  DELETE_MESSAGE_SUCCESS,
  DELETE_CONVERSATION_SUCCESS,
  UPDATE_MESSAGE_SUCCESS,
  ADD_REACTION_SUCCESS,
  REMOVE_REACTION_SUCCESS,
} from "../types";

const initialState = {
  conversations: [],
  activeConversation: null, // Stores the full conversation object
  messages: [],
  loadingConversations: true,
  loadingMessages: false,
  loadingOlderMessages: false,
  hasMoreOlderMessages: true,
  error: null,
  typingUsers: {},
  unreadCounts: {},
};

export default function chatReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case FETCH_CONVERSATIONS_SUCCESS:
      const currentUserId = action.meta?.currentUserId;
      const unreadCounts = payload.reduce((acc, conv) => {
        const lastMessage = conv.lastMessage;
        const lastMessageSenderId = lastMessage?.sender?._id;
        const hasCurrentUserRead = !currentUserId
          ? true
          : lastMessage?.readBy?.some((reader) =>
              typeof reader === "string"
                ? reader === currentUserId
                : reader?._id === currentUserId
            );

        if (
          lastMessage &&
          lastMessageSenderId !== currentUserId &&
          !hasCurrentUserRead
        ) {
          acc[conv._id] = 1;
        }
        return acc;
      }, {});
      return {
        ...state,
        conversations: payload,
        loadingConversations: false,
        error: null,
        unreadCounts,
      };
    case CREATE_CONVERSATION_SUCCESS: // 1-on-1 or existing
    case CREATE_GROUP_SUCCESS:
      // Avoid duplicates if conversation already exists and fetched
      const existingConv = state.conversations.find(
        (c) => c._id === payload._id
      );
      return {
        ...state,
        conversations: existingConv
          ? state.conversations.map((c) =>
              c._id === payload._id ? payload : c
            )
          : [payload, ...state.conversations],
        activeConversation:
          state.activeConversation?._id === payload._id
            ? payload
            : state.activeConversation || payload, // Set as active if it's the one created/accessed or if no active one
        loadingConversations: false,
      };
    case SET_ACTIVE_CONVERSATION:
      // return {
      //   ...state,
      //   activeConversation: payload,
      //   messages: [],
      //   typingUsers: { ...state.typingUsers, [payload?._id]: [] },
      //   error: null,
      // };
      return {
        ...state,
        activeConversation: payload,
        messages: [],
        loadingMessages: false, // Will be set true by getConversationMessages
        loadingOlderMessages: false,
        hasMoreOlderMessages: true, // Reset for the new conversation
        typingUsers: { ...state.typingUsers, [payload?._id]: [] },
        error: null,
      };
    case UPDATE_USER_STATUS: // Listen to user status updates here too
      if (state.activeConversation && state.activeConversation.members) {
        const memberIndex = state.activeConversation.members.findIndex(
          (m) => m._id === payload.userId
        );
        if (memberIndex > -1) {
          const updatedMembers = [...state.activeConversation.members];
          updatedMembers[memberIndex] = {
            ...updatedMembers[memberIndex],
            online: payload.online,
            lastSeen: payload.lastSeen,
          };
          return {
            ...state,
            activeConversation: {
              ...state.activeConversation,
              members: updatedMembers,
            },
          };
        }
      }
    case CLEAR_ACTIVE_CONVERSATION:
    case CLEAR_CHAT_MESSAGES: // Re-using for clearing messages of active conversation
      return {
        ...state,
        activeConversation: null,
        messages: [],
        typingUsers: {},
      };
    case SET_LOADING_MESSAGES:
      return { ...state, loadingMessages: true, hasMoreOlderMessages: true };
    case GET_MESSAGES_SUCCESS:
      return {
        ...state,
        messages: payload,
        loadingMessages: false,
        hasMoreOlderMessages: payload.length > 0,
        error: null,
      };
    case SET_LOADING_OLDER_MESSAGES:
      return { ...state, loadingOlderMessages: true };
    case GET_OLDER_MESSAGES_SUCCESS:
      // Prevent duplicates if the same (empty) payload is somehow re-dispatched
      if (payload.length === 0) {
        return {
          ...state,
          loadingOlderMessages: false,
          hasMoreOlderMessages: false,
        };
      }
      // Filter out any messages that might already exist in state.messages by _id
      // This is a safeguard against re-fetching the same batch, though backend logic should prevent it.
      const newMessage = payload.filter(
        (newMsg) =>
          !state.messages.some((existingMsg) => existingMsg._id === newMsg._id)
      );

      return {
        ...state,
        messages: [...newMessage, ...state.messages], // Prepend new older messages
        loadingOlderMessages: false,
        // If the number of messages received is less than the requested limit,
        // it's a strong indication there are no more older messages.
        hasMoreOlderMessages: newMessage.length >= (action.meta?.limit || 19),
      };

    case NO_MORE_OLDER_MESSAGES:
      return {
        ...state,
        hasMoreOlderMessages: false,
        loadingOlderMessages: false,
      };
    case RECEIVE_MESSAGE:
    case FORWARD_MESSAGE_SUCCESS: // Forwarded messages are also new messages
      // Add to messages if it's for the active conversation
      let newMessages = state.messages;
      let newUnreadCounts = { ...state.unreadCounts };
      if (
        state.activeConversation &&
        payload.conversation._id === state.activeConversation._id
      ) {
        // Avoid duplicates (e.g., sender gets echo)
        if (!state.messages.find((msg) => msg._id === payload._id)) {
          newMessages = [...state.messages, payload];
        }
      } else {
        // Increment unread count for this conversation if not active
        newUnreadCounts[payload.conversation._id] =
          (newUnreadCounts[payload.conversation._id] || 0) + 1;
      }
      // Update lastMessage in conversations list
      const updatedConversations = state.conversations
        .map((conv) => {
          if (conv._id === payload.conversation._id) {
            return {
              ...conv,
              lastMessage: payload,
              updatedAt: payload.timestamp,
            }; // Also update updatedAt for sorting
          }
          return conv;
        })
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)); // Keep sorted

      return {
        ...state,
        messages: newMessages,
        conversations: updatedConversations,
        unreadCounts: newUnreadCounts,
      };
    case ADD_TYPING_USER:
      if (
        !state.activeConversation ||
        payload.conversationId !== state.activeConversation._id
      )
        return state;
      return {
        ...state,
        typingUsers: {
          ...state.typingUsers,
          [payload.conversationId]: [
            ...new Set([
              ...(state.typingUsers[payload.conversationId] || []),
              payload.userId,
            ]),
          ],
        },
      };
    case REMOVE_TYPING_USER:
      if (
        !state.activeConversation ||
        payload.conversationId !== state.activeConversation._id
      )
        return state;
      return {
        ...state,
        typingUsers: {
          ...state.typingUsers,
          [payload.conversationId]: (
            state.typingUsers[payload.conversationId] || []
          ).filter((id) => id !== payload.userId),
        },
      };
    case FETCH_CONVERSATIONS_FAIL:
    case CONVERSATION_ACTION_FAIL:
    case GET_MESSAGES_FAIL:
      return {
        ...state,
        loadingConversations: false,
        loadingMessages: false,
        error: payload,
      };
    case SOCKET_GROUP_MEMBER_CHANGED: // Or more specific types
    case SOCKET_GROUP_DETAILS_UPDATED:
      return {
        ...state,
        conversations: state.conversations.map((conv) =>
          conv._id === payload.conversation._id ? payload.conversation : conv
        ),
        activeConversation:
          state.activeConversation?._id === payload.conversation._id
            ? payload.conversation
            : state.activeConversation,
      };
    case MARK_CONVERSATION_AS_READ_SUCCESS: {
      return {
        ...state,
        unreadCounts: {
          ...state.unreadCounts,
          [payload.conversationId]: 0,
        },
        conversations: state.conversations.map((conv) =>
          conv._id === payload.conversationId
            ? {
                ...conv,
                unreadCount: 0,
              }
            : conv
        ),
      };
    }
    case CLEAR_CONVERSATION_MESSAGES_SUCCESS:
      return {
        ...state,
        messages:
          state.activeConversation?._id === payload.conversationId
            ? []
            : state.messages,
        conversations: state.conversations.map((conv) =>
          conv._id === payload.conversationId
            ? { ...conv, lastMessage: null }
            : conv
        ),
        unreadCounts: {
          ...state.unreadCounts,
          [payload.conversationId]: 0,
        },
      };
    case DELETE_MESSAGE_SUCCESS:
      return {
        ...state,
        messages: state.messages.filter((msg) => msg._id !== payload.messageId),
        conversations: state.conversations.map((conv) => {
          if (conv.lastMessage?._id === payload.messageId) {
            return { ...conv, lastMessage: null };
          }
          return conv;
        }),
      };
    case DELETE_CONVERSATION_SUCCESS:
      return {
        ...state,
        conversations: state.conversations.filter(
          (conv) => conv._id !== payload.conversationId
        ),
        activeConversation:
          state.activeConversation?._id === payload.conversationId
            ? null
            : state.activeConversation,
        messages:
          state.activeConversation?._id === payload.conversationId
            ? []
            : state.messages,
        unreadCounts: {
          ...state.unreadCounts,
          [payload.conversationId]: 0,
        },
      };
    case UPDATE_MESSAGE_SUCCESS:
    case ADD_REACTION_SUCCESS:
    case REMOVE_REACTION_SUCCESS:
      return {
        ...state,
        messages: state.messages.map((msg) =>
          msg._id === payload.message._id ? payload.message : msg
        ),
      };
    default:
      return state;
  }
}
