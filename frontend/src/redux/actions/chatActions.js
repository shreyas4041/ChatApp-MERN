import api from "../../api";
import {
  forwardMessageSocket,
  sendMessageSocket,
} from "../../services/socketService";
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
  UPLOAD_FILE_PROGRESS,
  UPLOAD_FILE_SUCCESS,
  UPLOAD_FILE_FAIL,
  ADD_TYPING_USER,
  REMOVE_TYPING_USER,
  SET_LOADING_OLDER_MESSAGES,
  GET_OLDER_MESSAGES_SUCCESS,
  NO_MORE_OLDER_MESSAGES,
  CLEAR_CONVERSATION_MESSAGES_SUCCESS,
  MARK_CONVERSATION_AS_READ_SUCCESS,
  DELETE_MESSAGE_SUCCESS,
  DELETE_CONVERSATION_SUCCESS,
  UPDATE_MESSAGE_SUCCESS,
  ADD_REACTION_SUCCESS,
  REMOVE_REACTION_SUCCESS,
  UPDATE_CONVERSATION_SUCCESS,
  FETCH_SHARED_MEDIA_SUCCESS,
  OUTBOX_ADD,
  OUTBOX_UPDATE,
  OUTBOX_REMOVE,
} from "../types";
import { toast } from "react-toastify";
import { attempt } from "./request";
import { saveBlob } from "../../utils/chat";

// Called by socket listener when a new message arrives
export const receiveMessage = (message) => (dispatch, getState) => {
  dispatch({
    type: RECEIVE_MESSAGE,
    payload: message,
    meta: { currentUserId: getState().auth.user?._id || null },
  });
};

// Action to clear chat state, typically on logout or changing active chat
export const clearChatOnLogout = () => (dispatch) => {
  dispatch({ type: CLEAR_CHAT_MESSAGES });
};

// Fetch all conversations for the logged-in user
export const fetchConversations =
  (category = null, archived = null) =>
    async (dispatch, getState) => {
      try {
        let url = "/conversations";
        const params = new URLSearchParams();
        if (category) params.append("category", category);
        if (archived !== null) params.append("archived", archived);
        if (params.toString()) url += `?${params.toString()}`;

        const res = await api.get(url);
        dispatch({
          type: FETCH_CONVERSATIONS_SUCCESS,
          payload: res.data,
          meta: {
            currentUserId: getState().auth.user?._id || null,
            category,
            archived: archived === true || archived === "true",
          },
        });
      } catch (err) {
        const errorMessage = err.response?.data?.message || err.message;
        dispatch({
          type: FETCH_CONVERSATIONS_FAIL,
          payload: errorMessage,
        });
        // Removed error toast
      }
    };

// Access or Create a 1-on-1 Conversation
export const accessOrCreateConversation = (userId) => async (dispatch) => {
  try {
    const res = await api.post("/conversations", { userId });
    dispatch({
      type: CREATE_CONVERSATION_SUCCESS, // Re-using for simplicity
      payload: res.data,
    });
    dispatch(setActiveConversation(res.data)); // Automatically set as active
    return res.data; // Return conversation for further use if needed
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

// Create a new Group Chat
export const createGroupChat = (groupData) => async (dispatch) => {
  // { name, members: [userIds], groupAvatar (optional URL) }
  try {
    const res = await api.post("/conversations/group", groupData);
    dispatch({
      type: CREATE_GROUP_SUCCESS,
      payload: res.data,
    });
    dispatch(fetchConversations()); // Refresh conversation list
    dispatch(setActiveConversation(res.data)); // Set new group as active
    toast.success(`Group "${groupData.name}" created successfully!`, {
      position: "top-right",
    });
    return res.data;
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

// Set the currently active conversation
export const setActiveConversation = (conversation) => (dispatch) => {
  dispatch({
    type: SET_ACTIVE_CONVERSATION,
    payload: conversation,
  });
  if (conversation && conversation._id) {
    dispatch(getConversationMessages(conversation._id));
  } else {
    dispatch({ type: CLEAR_ACTIVE_CONVERSATION }); // Or a specific clear messages type
  }
};

// Get messages for a specific conversation
export const getConversationMessages =
  (conversationId, limit = 20) =>
    async (dispatch, getState) => {
      dispatch({ type: SET_LOADING_MESSAGES });
      try {
        const res = await api.get(
          `/conversations/${conversationId}/messages?limit=${limit}`,
        ); // Request with limit
        // The user may have switched chats while this request was in flight.
        if (getState().chat.activeConversation?._id !== conversationId) return;
        dispatch({
          type: GET_MESSAGES_SUCCESS,
          payload: res.data,
          meta: { limit }, // Pass limit to reducer for hasMoreOlderMessages logic
        });
      } catch (err) {
        if (getState().chat.activeConversation?._id !== conversationId) return;
        const errorMessage = err.response?.data?.message || err.message;
        dispatch({
          type: GET_MESSAGES_FAIL,
          payload: errorMessage,
        });
        // Removed error toast
      }
    };

export const getOlderConversationMessages =
  (conversationId, oldestMessageTimestamp, limit = 20) =>
    async (dispatch, getState) => {
      if (!oldestMessageTimestamp) {
        console.warn(
          "getOlderConversationMessages called without oldestMessageTimestamp",
        );
        dispatch({ type: NO_MORE_OLDER_MESSAGES }); // Can't paginate without a cursor
        return;
      }
      dispatch({ type: SET_LOADING_OLDER_MESSAGES });
      try {
        const res = await api.get(
          `/conversations/${conversationId}/messages?before=${encodeURIComponent(
            oldestMessageTimestamp,
          )}&limit=${limit}`,
        );
        if (getState().chat.activeConversation?._id !== conversationId) return;
        if (res.data && res.data.length > 0) {
          dispatch({
            type: GET_OLDER_MESSAGES_SUCCESS,
            payload: res.data, // Messages should come sorted oldest-first from this batch
            meta: { limit },
          });
        } else {
          dispatch({ type: NO_MORE_OLDER_MESSAGES });
        }
      } catch (err) {
        const errorMessage = err.response?.data?.message || err.message;
        dispatch({
          type: GET_MESSAGES_FAIL,
          payload: errorMessage,
        });
        dispatch({ type: NO_MORE_OLDER_MESSAGES });
        // Removed error toast
      }
    };

let outboxSequence = 0;
const nextClientId = () => `local-${Date.now()}-${(outboxSequence += 1)}`;

const transmit = (clientId, data) => (dispatch) =>
  sendMessageSocket(data, (result) => {
    if (result?.ok) dispatch({ type: OUTBOX_REMOVE, payload: clientId });
    else {
      dispatch({
        type: OUTBOX_UPDATE,
        payload: { clientId, status: "failed", error: result?.error || "Not sent" },
      });
    }
  });

// Sends a message. It stays in the outbox until the server confirms it, so a
// failure can be retried. The message itself arrives back over the socket.
export const sendMessageAction = (messageData) => (dispatch, getState) => {
  const { auth } = getState();
  if (!auth?.user?._id) {
    toast.error("Please log in again");
    return false;
  }
  const clientId = nextClientId();
  const data = { ...messageData, senderId: auth.user._id };
  dispatch({
    type: OUTBOX_ADD,
    payload: { clientId, data, status: "sending", createdAt: Date.now() },
  });
  dispatch(transmit(clientId, data));
  return true;
};

export const retryOutgoing = (item) => (dispatch) => {
  dispatch({ type: OUTBOX_REMOVE, payload: item.clientId });
  if (item.file) {
    dispatch(uploadFileAction(item.file, item.data.conversationId, item.data));
  } else {
    dispatch(sendMessageAction(item.data));
  }
};

export const discardOutgoing = (clientId) => ({ type: OUTBOX_REMOVE, payload: clientId });

// Forward one or more messages to one or more chats.
export const forwardMessagesAction = (messages, conversations) => (dispatch, getState) => {
  const forwarderId = getState().auth.user._id;
  let sent = 0;
  for (const conversation of conversations) {
    for (const message of messages) {
      const delivered = forwardMessageSocket({
        forwarderId,
        originalMessageContent: message.content,
        originalSenderId: message.originalSender?._id || message.sender?._id,
        newConversationId: conversation._id,
        type: message.type,
        fileUrl: message.fileUrl,
        fileName: message.fileName,
        fileSize: message.fileSize,
        mimeType: message.mimeType,
        location: message.location,
        sharedContact: message.sharedContact,
      });
      if (delivered) sent += 1;
    }
  }
  if (sent) toast.success(`Forwarded to ${conversations.length === 1 ? "1 chat" : `${conversations.length} chats`}.`);
  else toast.error("Could not forward: you are offline.");
  return sent;
};

// Delete several messages at once. `scope` is "me" or "everyone".
export const deleteMessages = (messages, scope) => async (dispatch) => {
  let failed = 0;
  for (const message of messages) {
    try {
      const { data } = await api.delete(`/messages/${message._id}`, { params: { scope } });
      dispatch({
        type: DELETE_MESSAGE_SUCCESS,
        payload: { messageId: message._id, nextLastMessage: data?.nextLastMessage },
      });
    } catch {
      failed += 1;
    }
  }
  if (failed) toast.error(`${failed} message(s) could not be deleted.`);
  else toast.success(`${messages.length} message(s) deleted.`);
};

// Upload a file and then send it as a message. `extra` carries e.g. threadRoot.
export const uploadFileAction = (file, conversationId, extra = {}) => async (dispatch) => {
  const formData = new FormData();
  formData.append("file", file);

  dispatch({
    type: UPLOAD_FILE_PROGRESS,
    payload: { progress: 0, fileName: file.name },
  });

  try {
    const res = await api.post("/files/upload", formData, {
      onUploadProgress: (progressEvent) => {
        const percentCompleted = Math.round(
          (progressEvent.loaded * 100) / progressEvent.total,
        );
        dispatch({
          type: UPLOAD_FILE_PROGRESS,
          payload: { progress: percentCompleted, fileName: file.name },
        });
      },
    });

    dispatch({
      type: UPLOAD_FILE_SUCCESS,
      payload: { ...res.data, fileName: file.name },
    });

    let messageType = "file";
    if (res.data.mimeType.startsWith("image/")) messageType = "image";
    else if (res.data.mimeType.startsWith("video/")) messageType = "video";
    else if (res.data.mimeType.startsWith("audio/")) messageType = "audio";

    dispatch(
      sendMessageAction({
        ...(extra.threadRoot && { threadRoot: extra.threadRoot }),
        conversationId,
        content: res.data.fileName,
        type: messageType,
        fileUrl: res.data.fileUrl,
        fileName: res.data.fileName,
        fileSize: res.data.fileSize,
        mimeType: res.data.mimeType,
        ...(extra.transcript && { transcript: extra.transcript }),
      }),
    );
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: UPLOAD_FILE_FAIL,
      payload: errorMessage,
    });
    // Keep the file so the person can retry.
    dispatch({
      type: OUTBOX_ADD,
      payload: {
        clientId: nextClientId(),
        file,
        data: { ...extra, conversationId, type: "file", content: file.name },
        status: "failed",
        error: errorMessage,
        createdAt: Date.now(),
      },
    });
  }
};

// Action for when a user starts typing
export const addTypingUserAction = (typingData) => ({
  // { conversationId, userId }
  type: ADD_TYPING_USER,
  payload: typingData,
});

// Action for when a user stops typing
export const removeTypingUserAction = (typingData) => ({
  // { conversationId, userId }
  type: REMOVE_TYPING_USER,
  payload: typingData,
});

// Action called by socket listener when a new message arrives
export const receiveNewMessage = receiveMessage;

export const addUserToGroup = (conversationId, userId) => async (dispatch) => {
  try {
    const res = await api.put(`/conversations/group/${conversationId}/add`, {
      userId,
    });
    return res.data;
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
    throw err;
  }
};

// Remove a User from a Group (or user leaves group)
export const removeUserFromGroup =
  (conversationId, userIdToRemove) => async (dispatch) => {
    try {
      const res = await api.put(
        `/conversations/group/${conversationId}/remove`,
        { userId: userIdToRemove },
      );
      toast.success("Removed from the conversation.", {
        position: "top-right",
      });
      // Backend emits socket event.
      return res.data;
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message;
      dispatch({
        type: CONVERSATION_ACTION_FAIL,
        payload: errorMessage,
      });
      // Removed error toast
      throw err;
    }
  };

// Rename a Group
export const renameGroupAction =
  (conversationId, newName) => async (dispatch) => {
    try {
      const res = await api.put(
        `/conversations/group/${conversationId}/rename`,
        { name: newName },
      );
      toast.success(`Group renamed to "${newName}"!`, {
        position: "top-right",
      });

      // Backend emits socket event.
      return res.data;
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message;
      dispatch({
        type: CONVERSATION_ACTION_FAIL,
        payload: errorMessage,
      });
      // Removed error toast
      throw err;
    }
  };

export const markConversationAsRead = (conversationId) => async (dispatch) => {
  try {
    await api.put(`/conversations/${conversationId}/mark-all-as-read`);
    dispatch({
      type: MARK_CONVERSATION_AS_READ_SUCCESS,
      payload: { conversationId },
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

export const clearConversationMessages =
  (conversationId, scope) => async (dispatch) => {
    try {
      await api.delete(`/conversations/${conversationId}/clear`, {
        params: scope ? { scope } : undefined,
      });
      dispatch({
        type: CLEAR_CONVERSATION_MESSAGES_SUCCESS,
        payload: { conversationId },
      });
      toast.success(
        scope === "everyone" ? "Cleared for everyone!" : "Chat cleared for you!",
        { position: "top-right" },
      );
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message;
      dispatch({
        type: CONVERSATION_ACTION_FAIL,
        payload: errorMessage,
      });
      toast.error(errorMessage || "Failed to clear chat", { position: "top-right" });
    }
  };

export const deleteMessage = (messageId, scope) => async (dispatch) => {
  try {
    const { data } = await api.delete(`/messages/${messageId}`, {
      params: scope ? { scope } : undefined,
    });
    dispatch({
      type: DELETE_MESSAGE_SUCCESS,
      payload: {
        messageId,
        nextLastMessage: data?.nextLastMessage,
      },
    });
    toast.success(
      scope === "everyone" ? "Message deleted for everyone!" : "Message deleted for you!",
      { position: "top-right" },
    );
  } catch (err) {
    console.error("Delete error:", err);
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
    toast.error(errorMessage || "Failed to delete", { position: "top-right" });
  }
};

export const deleteConversation = (conversationId, scope) => async (dispatch) => {
  try {
    await api.delete(`/conversations/${conversationId}`, {
      params: scope ? { scope } : undefined,
    });
    dispatch({
      type: DELETE_CONVERSATION_SUCCESS,
      payload: { conversationId },
    });
    toast.success(
      scope === "everyone" ? "Conversation deleted for everyone!" : "Conversation deleted for you!",
      { position: "top-right" },
    );
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
    toast.error(errorMessage || "Failed to delete conversation", { position: "top-right" });
  }
};

// Update conversation category
export const updateConversationCategory =
  (conversationId, category) => async (dispatch) => {
    try {
      const res = await api.put(`/conversations/${conversationId}/category`, {
        category,
      });
      dispatch({
        type: UPDATE_CONVERSATION_SUCCESS,
        payload: res.data,
      });
      toast.success("Category updated!", {
        position: "top-right",
      });
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message;
      dispatch({
        type: CONVERSATION_ACTION_FAIL,
        payload: errorMessage,
      });
    }
  };

// Archive/unarchive conversation
export const archiveConversation = (conversationId) => async (dispatch) => {
  try {
    const res = await api.put(`/conversations/${conversationId}/archive`);
    dispatch({
      type: UPDATE_CONVERSATION_SUCCESS,
      payload: res.data,
    });
    toast.success(
      res.data.isArchived
        ? "Conversation archived!"
        : "Conversation unarchived!",
      {
        position: "top-right",
      },
    );
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
  }
};

// Pin/unpin conversation
export const pinConversation = (conversationId) => async (dispatch) => {
  try {
    const res = await api.put(`/conversations/${conversationId}/pin`);
    dispatch({
      type: UPDATE_CONVERSATION_SUCCESS,
      payload: res.data,
    });
    toast.success(
      res.data.isPinned ? "Conversation pinned!" : "Conversation unpinned!",
      {
        position: "top-right",
      },
    );
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
  }
};

export const updateMessage = (messageId, content) => async (dispatch) => {
  try {
    const res = await api.put(`/messages/${messageId}`, { content });
    dispatch({
      type: UPDATE_MESSAGE_SUCCESS,
      payload: { message: res.data },
    });
    toast.success("Message updated!", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
  }
};

export const addReaction = (messageId, emoji) => async (dispatch) => {
  try {
    const res = await api.post(`/messages/${messageId}/reaction`, { emoji });
    dispatch({
      type: ADD_REACTION_SUCCESS,
      payload: { message: res.data },
    });
    toast.success("Reaction added!", { position: "top-right" });
  } catch (err) {
    console.error("Reaction error:", err);
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
    toast.error(errorMessage || "Failed to add reaction", {
      position: "top-right",
    });
  }
};

export const removeReaction = (messageId) => async (dispatch) => {
  try {
    const res = await api.delete(`/messages/${messageId}/reaction`);
    dispatch({
      type: REMOVE_REACTION_SUCCESS,
      payload: { message: res.data },
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: CONVERSATION_ACTION_FAIL,
      payload: errorMessage,
    });
  }
};

// Shared photos / files / links shown in the conversation info panel.
export const fetchSharedMedia = (conversationId) => async (dispatch) => {
  try {
    const res = await api.get(`/conversations/${conversationId}/media`);
    dispatch({ type: FETCH_SHARED_MEDIA_SUCCESS, payload: { conversationId, media: res.data } });
  } catch (err) {
    // The panel simply shows no files if this fails.
  }
};

export const getMessagesAround = (conversationId, messageId, limit = 30) => async (dispatch, getState) => {
  dispatch({ type: SET_LOADING_MESSAGES });
  try {
    const res = await api.get(
      `/conversations/${conversationId}/messages?around=${encodeURIComponent(messageId)}&limit=${limit}`,
    );
    if (getState().chat.activeConversation?._id !== conversationId) return;
    dispatch({
      type: GET_MESSAGES_SUCCESS,
      payload: res.data,
      meta: { limit },
    });
  } catch (err) {
    dispatch({
      type: GET_MESSAGES_FAIL,
      payload: err.response?.data?.message || err.message,
    });
  }
};

export const muteConversation = (conversationId, muted, durationMinutes = null) => async (dispatch) => {
  try {
    const res = await api.put(`/conversations/${conversationId}/mute`, { muted, durationMinutes });
    dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: res.data });
    toast.success(res.data.isMuted ? "Chat muted." : "Chat unmuted.");
  } catch (err) {
    toast.error(err.response?.data?.message || "Failed to update mute.");
  }
};

export const saveConversationDraft = (conversationId, draft, draftReplyTo = null) => async (dispatch) => {
  try {
    const res = await api.put(`/conversations/${conversationId}/draft`, {
      draft,
      draftReplyTo: draftReplyTo?._id || null,
    });
    dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: res.data });
  } catch {
    /* localStorage still holds the draft */
  }
};

export const setDisappearingDuration = (conversationId, duration) => async (dispatch) => {
  try {
    const res = await api.put(`/conversations/${conversationId}/disappearing`, { duration });
    dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: res.data });
    toast.success(duration > 0 ? "Disappearing messages updated." : "Disappearing messages turned off.");
  } catch (err) {
    toast.error(err.response?.data?.message || "Could not update timer.");
  }
};

export const togglePinMessage = (conversationId, messageId) => async (dispatch) => {
  try {
    const res = await api.put(`/conversations/${conversationId}/messages/${messageId}/pin`);
    dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: res.data });
    toast.success("Pinned messages updated.");
  } catch (err) {
    toast.error(err.response?.data?.message || "Could not update pin.");
  }
};

export const toggleStarMessage = (messageId) => async (dispatch) => {
  try {
    const res = await api.post(`/messages/${messageId}/star`);
    dispatch({ type: UPDATE_MESSAGE_SUCCESS, payload: { message: res.data } });
  } catch (err) {
    toast.error(err.response?.data?.message || "Could not update star.");
  }
};

export const createPollAction = (payload) => async () => {
  const res = await api.post("/messages/poll", payload);
  return res.data;
};

export const votePollAction = (messageId, optionId) => async (dispatch) => {
  try {
    const res = await api.post(`/messages/${messageId}/poll/vote`, { optionId });
    dispatch({ type: UPDATE_MESSAGE_SUCCESS, payload: { message: res.data } });
    return res.data;
  } catch (err) {
    toast.error(err.response?.data?.message || "Could not submit vote.");
    return null;
  }
};

export const closePollAction = (messageId) => async (dispatch) => {
  try {
    const res = await api.post(`/messages/${messageId}/poll/close`);
    dispatch({ type: UPDATE_MESSAGE_SUCCESS, payload: { message: res.data } });
  } catch (err) {
    toast.error(err.response?.data?.message || "Could not close poll.");
  }
};

export const updateGroupAdmins = (conversationId, userId, isAdmin) => async (dispatch) => {
  const res = await api.put(`/conversations/group/${conversationId}/admins`, { userId, isAdmin });
  dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: res.data });
  return res.data;
};

export const updateGroupSettings = (conversationId, settings) => async (dispatch) => {
  const res = await api.put(`/conversations/group/${conversationId}/settings`, settings);
  dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: res.data });
  return res.data;
};

export const generateGroupInviteLink = (conversationId) => async (dispatch) => {
  const res = await api.post(`/conversations/group/${conversationId}/invite-link`);
  dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: res.data });
  return res.data;
};

export const revokeGroupInviteLink = (conversationId) => async (dispatch) => {
  const res = await api.delete(`/conversations/group/${conversationId}/invite-link`);
  dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: res.data });
  return res.data;
};

const applyConversation = (call, fallback) => async (dispatch) => {
  const data = await attempt(async () => (await call()).data, fallback);
  if (data) dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: data });
  return data;
};

export const markUnreadFrom = (conversationId, messageId) =>
  applyConversation(() => api.put(`/conversations/${conversationId}/mark-unread`, { messageId }));

export const setNotifyLevel = (conversationId, level) =>
  applyConversation(() => api.put(`/conversations/${conversationId}/notify-level`, { level }));

export const setConversationWallpaper = (conversationId, wallpaper) =>
  applyConversation(() => api.put(`/conversations/${conversationId}/wallpaper`, { wallpaper }));

export const updateGroupDetails = (conversationId, details) =>
  applyConversation(() => api.put(`/conversations/group/${conversationId}/details`, details));

export const updateGroupPhoto = (conversationId, file) => {
  const form = new FormData();
  form.append("avatar", file);
  return applyConversation(
    () => api.put(`/conversations/group/${conversationId}/avatar`, form),
    "Could not change the photo.",
  );
};

export const exportChat = (conversationId, format, name) => async () => {
  const blob = await attempt(
    async () =>
      (await api.get(`/conversations/${conversationId}/export`, { params: { format }, responseType: "blob" }))
        .data,
    "Could not export this chat.",
  );
  if (blob) saveBlob(blob, `${name.replace(/[^\p{L}\p{N}_-]+/gu, "_") || "chat"}.${format}`);
};

export const updateConversationNotes = (conversationId, notes) =>
  applyConversation(
    () => api.put(`/conversations/${conversationId}/notes`, { notes }),
    "Could not save notes",
  );

export const addConversationTask = (conversationId, text, details = {}) =>
  applyConversation(
    () => api.post(`/conversations/${conversationId}/tasks`, { text, ...details }),
    "Could not add task",
  );

export const updateConversationTask = (conversationId, taskId, patch) =>
  applyConversation(
    () => api.put(`/conversations/${conversationId}/tasks/${taskId}`, patch),
    "Could not update task",
  );

export const deleteConversationTask = (conversationId, taskId) =>
  applyConversation(
    () => api.delete(`/conversations/${conversationId}/tasks/${taskId}`),
    "Could not delete task",
  );

export const updateNotificationLevel = (conversationId, payload) =>
  applyConversation(
    () => api.put(`/conversations/${conversationId}/notification-level`, payload),
    "Could not update notifications",
  );

export const translateMessageAction = (messageId, targetLang = "en") => () =>
  attempt(
    async () => (await api.post(`/messages/${messageId}/translate`, { targetLang })).data,
    "Could not translate message.",
  );

export const saveMessageTranscript = (messageId, transcript) => () =>
  attempt(
    async () => (await api.put(`/messages/${messageId}/transcript`, { transcript })).data,
    "Could not save transcript.",
  );

// Your private chat with yourself, created the first time you open it.
export const openSavedMessages = () => async (dispatch, getState) => {
  const data = await attempt(
    async () => (await api.post("/conversations/saved")).data,
    "Could not open Saved Messages.",
  );
  if (!data) return;
  if (getState().chat.activeConversation?._id !== data._id) dispatch(setActiveConversation(data));
  dispatch({ type: CREATE_GROUP_SUCCESS, payload: data });
};

export const previewGroupInvite = (inviteCode) => async () => {
  try {
    const { data } = await api.get(`/conversations/invite/${encodeURIComponent(inviteCode)}`);
    return { preview: data };
  } catch (err) {
    return { error: err.response?.data?.message || "Invite link is invalid or expired." };
  }
};

export const joinGroupByInvite = (inviteCode) => async (dispatch) => {
  try {
    const { data } = await api.post(`/conversations/invite/${encodeURIComponent(inviteCode)}/join`);
    dispatch({ type: CREATE_GROUP_SUCCESS, payload: data });
    dispatch(setActiveConversation(data));
    return { conversation: data };
  } catch (err) {
    return { error: err.response?.data?.message || "Could not join group." };
  }
};

export const fetchMyPollVote = (messageId) => async () => {
  const { data } = await api.get(`/messages/${messageId}/poll/my-vote`);
  return data.myVotes || [];
};

export const fetchScheduledMessages = (conversationId) => async () => {
  const { data } = await api.get(`/messages/scheduled?conversationId=${conversationId}`);
  return data || [];
};

export const createScheduledMessage = (payload) => async () => {
  const { data } = await api.post("/messages/scheduled", payload);
  return data;
};

export const cancelScheduledMessage = (id) => async () => {
  await api.delete(`/messages/scheduled/${id}`);
};

export const fetchMyTasks = () => async () => {
  const data = await attempt(async () => (await api.get("/conversations/tasks/mine")).data);
  return data || [];
};

export const fetchActiveDrafts = () => async () => {
  const { data } = await api.get("/conversations?archived=false");
  return Array.isArray(data) ? data : [];
};

export const fetchStarredMessages = (conversationId) => async () => {
  const url = conversationId ? `/messages/starred?conversationId=${conversationId}` : "/messages/starred";
  const { data } = await api.get(url);
  return data || [];
};

export const fetchLinkPreview = (url) => async () => {
  const { data } = await api.get(`/messages/link-preview?url=${encodeURIComponent(url)}`);
  return data;
};

export const searchGifs = (query) => async () => {
  const { data } = await api.get(`/messages/gifs?q=${encodeURIComponent(query)}`);
  return data || [];
};
