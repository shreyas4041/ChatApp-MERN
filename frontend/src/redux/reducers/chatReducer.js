import {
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
  UPDATE_CONVERSATION_SUCCESS,
  SOCKET_CONVERSATION_ADDED,
  USER_STATUS_TEXT_UPDATED,
  LOGOUT,
  FETCH_SHARED_MEDIA_SUCCESS,
  OUTBOX_ADD,
  OUTBOX_UPDATE,
  OUTBOX_REMOVE,
  THREAD_REPLY_RECEIVED,
  THREAD_UPDATED,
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
  // What the current conversation list was fetched with (category / archived),
  // so single-item updates know whether a conversation still belongs in it.
  listFilter: { category: null, archived: false },
  sharedMedia: {}, // conversationId -> { photos, videos, files, audio, voice, links }
  outbox: [], // messages still being sent, or that failed
  unreadMarker: null, // { conversationId, count } when the chat was opened
};

// Merge a (possibly partial) conversation update without losing fields the
// payload did not include (e.g. lastMessage, unreadCount).
const mergeConversation = (existing, incoming) => ({ ...existing, ...incoming });

const belongsInList = (conversation, filter) => {
  if (!!conversation.isArchived !== !!filter.archived) return false;
  if (
    filter.category &&
    filter.category !== "all" &&
    conversation.category !== filter.category
  ) {
    return false;
  }
  return true;
};

export default function chatReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case FETCH_CONVERSATIONS_SUCCESS:
      const currentUserId = action.meta?.currentUserId;
      const unreadCounts = payload.reduce((acc, conv) => {
        // The server computes the real number of unread messages.
        if (typeof conv.unreadCount === "number") {
          if (conv.unreadCount > 0) acc[conv._id] = conv.unreadCount;
          return acc;
        }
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
        listFilter: {
          category: action.meta?.category ?? null,
          archived: !!action.meta?.archived,
        },
      };
    case UPDATE_CONVERSATION_SUCCESS: {
      // One conversation changed (pin / archive / category). Replace only that
      // item, and drop it if it no longer matches the list being shown.
      const current = state.conversations.find((c) => c._id === payload._id);
      const merged = current ? mergeConversation(current, payload) : payload;
      const conversations = belongsInList(merged, state.listFilter)
        ? state.conversations.map((c) => (c._id === merged._id ? merged : c))
        : state.conversations.filter((c) => c._id !== merged._id);
      conversations.sort((a, b) => {
        if (!!a.isPinned !== !!b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.updatedAt) - new Date(a.updatedAt);
      });
      return {
        ...state,
        conversations,
        // "Mark unread" is the one update that changes the badge.
        unreadCounts: payload.markedUnreadFrom
          ? { ...state.unreadCounts, [payload._id]: payload.unreadCount }
          : state.unreadCounts,
        activeConversation:
          state.activeConversation?._id === merged._id
            ? mergeConversation(state.activeConversation, payload)
            : state.activeConversation,
      };
    }
    case SOCKET_CONVERSATION_ADDED:
      if (
        state.conversations.some((c) => c._id === payload._id) ||
        !belongsInList(payload, state.listFilter)
      ) {
        return state;
      }
      return {
        ...state,
        conversations: [payload, ...state.conversations],
        unreadCounts: payload.unreadCount
          ? { ...state.unreadCounts, [payload._id]: payload.unreadCount }
          : state.unreadCounts,
      };
    case LOGOUT:
      return { ...initialState };
    case FETCH_SHARED_MEDIA_SUCCESS:
      return {
        ...state,
        sharedMedia: { ...state.sharedMedia, [payload.conversationId]: payload.media },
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
        unreadMarker: {
          conversationId: payload?._id,
          count: state.unreadCounts[payload?._id] || 0,
        },
        messages: [],
        loadingMessages: false, // Will be set true by getConversationMessages
        loadingOlderMessages: false,
        hasMoreOlderMessages: true, // Reset for the new conversation
        typingUsers: { ...state.typingUsers, [payload?._id]: [] },
        error: null,
      };
    case UPDATE_USER_STATUS: { // Listen to user status updates here too
      const conversationsWithPresence = state.conversations.map((conversation) => ({
        ...conversation,
        members: (conversation.members || []).map((member) =>
          member._id === payload.userId
            ? {
                ...member,
                online: payload.online,
                lastSeen: payload.lastSeen ?? member.lastSeen,
              }
            : member,
        ),
      }));

      const activeConversationWithPresence = state.activeConversation
        ? {
            ...state.activeConversation,
            members: (state.activeConversation.members || []).map((member) =>
              member._id === payload.userId
                ? {
                    ...member,
                    online: payload.online,
                    lastSeen: payload.lastSeen ?? member.lastSeen,
                  }
                : member,
            ),
          }
        : null;

      return {
        ...state,
        conversations: conversationsWithPresence,
        activeConversation: activeConversationWithPresence,
      };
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
        // A short first page means there is nothing older to load.
        hasMoreOlderMessages: payload.length >= (action.meta?.limit || 20),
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
      } else if (payload.sender?._id !== action.meta?.currentUserId || payload.botName) {
        // Increment unread count for this conversation if not active
        newUnreadCounts[payload.conversation._id] =
          (newUnreadCounts[payload.conversation._id] || 0) + 1;
      }
      // Update lastMessage in conversations list (or restore if previously hidden)
      const convId = payload.conversation?._id;
      const convExists = state.conversations.some((conv) => conv._id === convId);
      const baseList =
        !convExists && payload.conversation && belongsInList(payload.conversation, state.listFilter)
          ? [{ ...payload.conversation, lastMessage: payload, updatedAt: payload.timestamp }, ...state.conversations]
          : state.conversations;
      const updatedConversations = baseList
        .map((conv) => {
          if (conv._id === convId) {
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
          conv._id === payload.conversation._id
            ? mergeConversation(conv, payload.conversation)
            : conv
        ),
        activeConversation:
          state.activeConversation?._id === payload.conversation._id
            ? mergeConversation(state.activeConversation, payload.conversation)
            : state.activeConversation,
      };
    case MARK_CONVERSATION_AS_READ_SUCCESS: {
      // Somebody else read the conversation: reflect it on the messages
      // (double ticks) when that conversation is open.
      const readerId = payload.userId;
      const readAt = payload.readAt || new Date().toISOString();
      const messagesWithReader =
        readerId && state.activeConversation?._id === payload.conversationId
          ? state.messages.map((msg) => {
              const readBy = (msg.readBy || []).map((r) => r?._id || r);
              if (readBy.includes(readerId)) return msg;
              const receipts = msg.readReceipts || [];
              return {
                ...msg,
                readBy: [...readBy, readerId],
                readReceipts: [...receipts, { user: readerId, readAt }],
              };
            })
          : state.messages;
      if (readerId) {
        return { ...state, messages: messagesWithReader };
      }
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
            return {
              ...conv,
              lastMessage:
                payload.nextLastMessage !== undefined ? payload.nextLastMessage : null,
            };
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
        messages: state.messages.map((msg) => {
          if (msg._id !== payload.message._id) return msg;
          const incoming = payload.message;
          return {
            ...msg,
            ...incoming,
            // Never let an unpopulated id replace a populated object.
            sender:
              incoming.sender && typeof incoming.sender === "object"
                ? incoming.sender
                : msg.sender,
            conversation:
              incoming.conversation && typeof incoming.conversation === "object"
                ? incoming.conversation
                : msg.conversation,
          };
        }),
      };
    case USER_STATUS_TEXT_UPDATED: {
      const applyStatus = (member) =>
        member._id === payload.userId ? { ...member, status: payload.status } : member;
      return {
        ...state,
        conversations: state.conversations.map((conv) => ({
          ...conv,
          members: (conv.members || []).map(applyStatus),
        })),
        activeConversation: state.activeConversation
          ? {
              ...state.activeConversation,
              members: (state.activeConversation.members || []).map(applyStatus),
            }
          : null,
      };
    }
    case OUTBOX_ADD:
      return { ...state, outbox: [...state.outbox, payload] };
    case OUTBOX_UPDATE:
      return {
        ...state,
        outbox: state.outbox.map((o) => (o.clientId === payload.clientId ? { ...o, ...payload } : o)),
      };
    case OUTBOX_REMOVE:
      return { ...state, outbox: state.outbox.filter((o) => o.clientId !== payload) };
    case THREAD_REPLY_RECEIVED:
    case THREAD_UPDATED:
      return {
        ...state,
        messages: state.messages.map((msg) =>
          msg._id === payload.rootId
            ? { ...msg, replyCount: payload.replyCount, lastReplyAt: payload.lastReplyAt }
            : msg,
        ),
      };
    default:
      return state;
  }
}
