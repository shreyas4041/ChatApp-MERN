import api from "../../api";
import {
  forwardMessageSocket,
  sendMessageSocket,
} from "../../services/socketService";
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
} from "../types";
import { toast } from "react-toastify";

export const setActiveChat = (user) => (dispatch) => {
  dispatch({
    type: SET_ACTIVE_CHAT,
    payload: user, // user object
  });
  if (user) {
    dispatch(getMessages(user._id));
  }
};

export const getMessages = (userId) => async (dispatch) => {
  dispatch({ type: SET_LOADING_MESSAGES });
  try {
    const res = await api.get(`/messages/${userId}`);
    dispatch({
      type: GET_MESSAGES_SUCCESS,
      payload: res.data,
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    console.error(`Failed to load messages for user ${userId}:`, errorMessage); // Log for debugging
    dispatch({
      type: GET_MESSAGES_FAIL,
      payload: errorMessage,
    });
    // Error toast was already removed
  }
};

// Called by socket listener when a new message arrives
export const receiveMessage = (message) => (dispatch) => {
  dispatch({
    type: RECEIVE_MESSAGE,
    payload: message,
  });
};

// Action to clear chat state, typically on logout or changing active chat
export const clearChatOnLogout = () => (dispatch) => {
  dispatch({ type: CLEAR_CHAT_MESSAGES });
};

// Fetch all conversations for the logged-in user
export const fetchConversations = () => async (dispatch, getState) => {
  try {
    const res = await api.get("/conversations");
    console.log("Fetched conversations: ", res.data);
    dispatch({
      type: FETCH_CONVERSATIONS_SUCCESS,
      payload: res.data,
      meta: { currentUserId: getState().auth.user?._id || null },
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
    toast.success("Conversation started!", {
      position: "top-right",
    });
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
  async (dispatch) => {
    dispatch({ type: SET_LOADING_MESSAGES });
    try {
      const res = await api.get(
        `/conversations/${conversationId}/messages?limit=${limit}`
      ); // Request with limit
      dispatch({
        type: GET_MESSAGES_SUCCESS,
        payload: res.data,
        meta: { limit }, // Pass limit to reducer for hasMoreOlderMessages logic
      });
    } catch (err) {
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
  async (dispatch) => {
    if (!oldestMessageTimestamp) {
      console.warn(
        "getOlderConversationMessages called without oldestMessageTimestamp"
      );
      dispatch({ type: NO_MORE_OLDER_MESSAGES }); // Can't paginate without a cursor
      return;
    }
    dispatch({ type: SET_LOADING_OLDER_MESSAGES });
    try {
      const res = await api.get(
        `/conversations/${conversationId}/messages?before=${encodeURIComponent(
          oldestMessageTimestamp
        )}&limit=${limit}`
      );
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

// Action to send a message (this primarily calls the socket emitter)
// The actual message saving and Redux state update (RECEIVE_MESSAGE) happens via socket echo from server.
export const sendMessageAction = (messageData) => (dispatch, getState) => {
  // messageData: { conversationId, content, type, fileUrl, fileName, fileSize, mimeType }
  const { auth } = getState();
  
  if (!auth?.user?._id) {
    console.error("User not authenticated");
    toast.error("Please log in again");
    return;
  }
  
  const fullMessageData = {
    ...messageData,
    senderId: auth.user._id,
  };
  
  console.log("Sending message:", fullMessageData);
  sendMessageSocket(fullMessageData);
};
// Action to forward a message
export const forwardMessageAction = (forwardData) => (dispatch, getState) => {
  // forwardData: { originalMessageContent, originalSenderId, newConversationId, type, fileUrl, fileName, mimeType }
  const { auth } = getState();
  const fullForwardData = {
    ...forwardData,
    forwarderId: auth.user._id,
  };
  forwardMessageSocket(fullForwardData); // Use the renamed socket emitter for forwarding
  toast.success("Message forwarded successfully!", {
    position: "top-right",
  });
};

// Upload a file and then send it as a message
export const uploadFileAction = (file, conversationId) => async (dispatch) => {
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
          (progressEvent.loaded * 100) / progressEvent.total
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

    const messageData = {
      conversationId,
      content: res.data.fileName,
      type: messageType,
      fileUrl: res.data.fileUrl,
      fileName: res.data.fileName,
      fileSize: res.data.fileSize,
      mimeType: res.data.mimeType,
    };
    dispatch(sendMessageAction(messageData));
    toast.success(`File "${file.name}" uploaded and sent!`, {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: UPLOAD_FILE_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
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
export const receiveNewMessage = (message) => (dispatch) => {
  dispatch({
    type: RECEIVE_MESSAGE,
    payload: message,
  });
};

export const addUserToGroup = (conversationId, userId) => async (dispatch) => {
  try {
    const res = await api.put(`/conversations/group/${conversationId}/add`, {
      userId,
    });
    toast.success("User added to group successfully!", {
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
    throw err;
  }
};

// Remove a User from a Group (or user leaves group)
export const removeUserFromGroup =
  (conversationId, userIdToRemove) => async (dispatch) => {
    try {
      const res = await api.put(
        `/conversations/group/${conversationId}/remove`,
        { userId: userIdToRemove }
      );
      toast.success("User removed from group successfully!", {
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
        { name: newName }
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
  (conversationId) => async (dispatch) => {
    try {
      await api.delete(`/conversations/${conversationId}/clear`);
      dispatch({
        type: CLEAR_CONVERSATION_MESSAGES_SUCCESS,
        payload: { conversationId },
      });
      toast.success("Conversation messages cleared!", {
        position: "top-right",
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

export const deleteMessage = (messageId) => async (dispatch) => {
  try {
    console.log("Deleting message:", messageId);
    await api.delete(`/messages/${messageId}`);
    dispatch({
      type: DELETE_MESSAGE_SUCCESS,
      payload: { messageId },
    });
    toast.success("Message deleted!", {
      position: "top-right",
    });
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

export const deleteConversation = (conversationId) => async (dispatch) => {
  try {
    await api.delete(`/conversations/${conversationId}`);
    dispatch({
      type: DELETE_CONVERSATION_SUCCESS,
      payload: { conversationId },
    });
    toast.success("Conversation deleted successfully!", {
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
    console.log("Adding reaction:", messageId, emoji);
    const res = await api.post(`/messages/${messageId}/reaction`, { emoji });
    console.log("Reaction added:", res.data);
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
    toast.error(errorMessage || "Failed to add reaction", { position: "top-right" });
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
