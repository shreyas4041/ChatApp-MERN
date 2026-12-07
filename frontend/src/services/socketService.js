import io from "socket.io-client";
import { toast } from "react-toastify";
import { forceLogout } from "../redux/actions/authActions";
import {
  addTypingUserAction,
  fetchConversations,
  receiveMessage,
  removeTypingUserAction,
} from "../redux/actions/chatActions";
import { updateUserStatus } from "../redux/actions/userActions";
import {
  fetchFriends,
  fetchPendingRequests,
  fetchSentRequests,
} from "../redux/actions/friendRequestActions";
import store from "../redux/store";
import {
  finishCall,
  handleCallAccepted,
  handleIncomingCall,
  setPeerMediaState,
} from "../redux/actions/callActions";
import {
  CALL_HOLD_STATE,
  CALL_WAITING_CLEARED,
  CALL_WAITING_RECEIVED,
  CLEAR_HELD_CALL,
  PROMOTE_HELD_CALL,
} from "../redux/types";
import { fetchUnseenMissedCount } from "../redux/actions/callHistoryActions";
import { isCallActive, peerOfCall, pushCallSignal } from "./callSignaling";
import {
  addNotification,
  fetchNotifications,
} from "../redux/actions/notificationActions";
import { showDesktopNotification } from "./notificationClient";
import {
  CLEAR_CONVERSATION_MESSAGES_SUCCESS,
  CLEAR_CALL_HISTORY_SUCCESS,
  DELETE_CONVERSATION_SUCCESS,
  DELETE_MESSAGE_SUCCESS,
  MARK_CONVERSATION_AS_READ_SUCCESS,
  MARK_NOTIFICATIONS_AS_READ,
  REMOVE_NOTIFICATION,
  REMOVE_CALL_HISTORY_ENTRY,
  SOCKET_CONVERSATION_ADDED,
  SOCKET_GROUP_DETAILS_UPDATED,
  SET_BLOCKED_BY_USER,
  UPDATE_CONVERSATION_SUCCESS,
  USER_STATUS_TEXT_UPDATED,
  ADD_CALL_HISTORY_ENTRY,
  HUDDLE_UPDATED,
  THREAD_REPLY_RECEIVED,
  THREAD_UPDATED,
  USER_PREFERENCES_UPDATED,
  WORKSPACE_REMOVED,
} from "../redux/types";
import { fetchWorkspaces } from "../redux/actions/workspaceActions";
import { fetchStories } from "../redux/actions/storyActions";
import { isInDnd } from "../utils/chat";

let socket;
const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:8080";
// const SOCKET_URL = "http://192.168.3.34:8080" || "http://localhost:8080";

// const getPeerConnection = () => {
//   return window.currentPeerConnection;
// };

// Name of the user the current socket belongs to, to detect account switches.
let socketUserId = null;

export const initializeSocket = (dispatch, userId) => {
  // `socket.connected` is false while the socket is still connecting, so only
  // checking that created a second socket (and doubled every event).
  if (socket) {
    if (socketUserId === userId) return;
    disconnectSocket();
  }

  const token = localStorage.getItem("token");
  socketUserId = userId;
  socket = io(SOCKET_URL, { auth: { token }, query: { userId } });

  socket.on("newMessage", (message) => {
    dispatch(receiveMessage(message));

    const state = store.getState();
    const myId = state.auth.user?._id;
    const conv = state.chat.conversations.find((c) => c._id === message.conversation?._id);
    const activeId = state.chat.activeConversation?._id;

    // A message for a conversation we have not loaded (new chat, or one
    // created by someone else): refresh the list so it shows up.
    if (!conv) dispatch(fetchConversations());

    const mentionsMe = (message.mentions || []).some((m) => (m?._id || m) === myId);
    const level = conv?.notifyLevel || (conv?.isChannel ? "mentions" : "all");
    if (
      (message.sender?._id !== myId || message.botName) &&
      level !== "off" &&
      (mentionsMe || (level === "all" && !conv?.isMuted)) &&
      !isInDnd(state.auth.user) &&
      (document.hidden || activeId !== message.conversation?._id)
    ) {
      const senderName = message.sender?.username || "New message";
      const title = conv?.isGroupChat
        ? `${message.botName || senderName} in ${conv.isChannel ? "#" : ""}${conv.name}`
        : senderName;
      const body = message.content || `[${message.type || "attachment"}]`;
      showDesktopNotification(title, body);
    }
  });

  socket.on("messageUpdated", (message) => {
    dispatch({ type: "UPDATE_MESSAGE_SUCCESS", payload: { message } });
  });

  socket.on("userStatusChanged", (statusData) => {
    dispatch(updateUserStatus(statusData));
  });

  socket.on("presenceSnapshot", ({ onlineUserIds = [] }) => {
    const seenOnlineUsers = new Set(onlineUserIds);
    const state = store.getState();
    const knownUsers = [
      ...(state.users?.users || []),
      ...(state.users?.friends || []),
      ...(state.chat?.conversations || []).flatMap(
        (conversation) => conversation.members || [],
      ),
    ];

    const uniqueKnownUsers = Array.from(
      new Map(knownUsers.map((user) => [user?._id, user])).values(),
    ).filter((user) => user?._id);

    uniqueKnownUsers.forEach((user) => {
      dispatch(
        updateUserStatus({
          userId: user._id,
          online: seenOnlineUsers.has(user._id),
          lastSeen:
            seenOnlineUsers.has(user._id) ? user.lastSeen : user.lastSeen || null,
        }),
      );
    });
  });

  socket.on("messageError", (error) => {
    console.error("Socket Message Error:", error);
    toast.error(error?.message || "Message could not be sent.");
  });

  socket.on("disconnect", (reason) => {
    console.log("Socket disconnected:", reason);
  });

  socket.on("connect_error", (err) => {
    console.error("Socket connection error:", err.message);
  });

  // Another device pressed "log out this device" (or the password changed).
  socket.on("sessionRevoked", () => {
    dispatch(forceLogout("You were signed out of this device."));
  });

  // Call history: the server tells both people whenever a call changes state.
  socket.on("callLogUpdated", (entry) => {
    dispatch({ type: ADD_CALL_HISTORY_ENTRY, payload: entry });
    if (entry.direction === "incoming") dispatch(fetchUnseenMissedCount());
  });

  registerCallEvents(socket, dispatch);

  socket.on("conversationAdded", (conversation) => {
    dispatch({ type: SOCKET_CONVERSATION_ADDED, payload: conversation });
  });

  socket.on("blockedByUser", ({ blockedBy }) => {
    dispatch({
      type: SET_BLOCKED_BY_USER,
      payload: { userId: String(blockedBy), blocked: true },
    });
  });

  socket.on("unblockedByUser", ({ unblockedBy }) => {
    dispatch({
      type: SET_BLOCKED_BY_USER,
      payload: { userId: String(unblockedBy), blocked: false },
    });
  });

  socket.on("userStatusUpdated", ({ userId: statusUserId, status }) => {
    if (statusUserId === store.getState().auth.user?._id) {
      dispatch({ type: USER_PREFERENCES_UPDATED, payload: { status } });
    }
    dispatch({
      type: USER_STATUS_TEXT_UPDATED,
      payload: { userId: statusUserId, status },
    });
  });

  socket.on("typing", ({ conversationId, userId, isTyping }) => {
    if (isTyping) {
      dispatch(addTypingUserAction({ conversationId, userId }));
    } else {
      dispatch(removeTypingUserAction({ conversationId, userId }));
    }
  });

  socket.on("newFriendRequest", (requestData) => {
    dispatch(fetchPendingRequests());
  });

  socket.on("friendRequestAccepted", (data) => {
    dispatch(fetchFriends());
  });

  // Something changed between me and another person (request, unfriend, block).
  socket.on("friendsUpdated", () => {
    dispatch(fetchFriends());
    dispatch(fetchPendingRequests());
    dispatch(fetchSentRequests());
    dispatch(fetchNotifications());
  });

  socket.on("threadReply", (payload) => {
    dispatch({ type: THREAD_REPLY_RECEIVED, payload });
  });
  socket.on("threadUpdated", (payload) => {
    dispatch({ type: THREAD_UPDATED, payload });
  });
  socket.on("workspaceUpdated", () => dispatch(fetchWorkspaces()));
  socket.on("workspaceRemoved", ({ workspaceId }) => {
    dispatch({ type: WORKSPACE_REMOVED, payload: workspaceId });
  });
  socket.on("huddleUpdated", (payload) => {
    dispatch({ type: HUDDLE_UPDATED, payload });
  });
  socket.on("storiesUpdated", () => dispatch(fetchStories()));

  socket.on("newNotification", (notification) => {
    dispatch(addNotification(notification));
  });

  socket.on("notificationRemoved", ({ notificationId }) => {
    dispatch({ type: REMOVE_NOTIFICATION, payload: { notificationId } });
  });

  socket.on("conversationCleared", ({ conversationId }) => {
    dispatch({
      type: CLEAR_CONVERSATION_MESSAGES_SUCCESS,
      payload: { conversationId },
    });
  });
  socket.on("messageDeleted", ({ messageId, conversationId, nextLastMessage }) => {
    dispatch({
      type: DELETE_MESSAGE_SUCCESS,
      payload: { messageId, conversationId, nextLastMessage },
    });
  });

  socket.on("conversationUpdated", (conversation) => {
    if (conversation?._id) {
      dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: conversation });
    }
  });

  socket.on("callHistoryDeleted", ({ callId }) => {
    if (callId) dispatch({ type: REMOVE_CALL_HISTORY_ENTRY, payload: callId });
  });

  socket.on("callHistoryCleared", () => {
    dispatch({ type: CLEAR_CALL_HISTORY_SUCCESS });
  });

  socket.on("groupDetailsUpdated", (conversation) => {
    console.log("Group details updated:", conversation);
    dispatch({
      type: SOCKET_GROUP_DETAILS_UPDATED,
      payload: { conversation },
    });
  });
  socket.on("notificationsMarkedAsRead", ({ notificationId, updatedCount }) => {
    console.log(
      `Notifications marked as read: ${notificationId || "all"
      }, count: ${updatedCount}`
    );
    dispatch({
      type: MARK_NOTIFICATIONS_AS_READ,
      payload: { notificationId },
    });
  });
  socket.on("conversationDeleted", ({ conversationId }) => {
    dispatch({
      type: DELETE_CONVERSATION_SUCCESS,
      payload: { conversationId },
    });
  });

  socket.on("conversationRead", ({ conversationId, userId, readAt, isSelfSync }) => {
    const currentUserId = store.getState().auth.user?._id;
    if (isSelfSync || userId === currentUserId) {
      dispatch({
        type: MARK_CONVERSATION_AS_READ_SUCCESS,
        payload: { conversationId },
      });
      return;
    }
    dispatch({
      type: MARK_CONVERSATION_AS_READ_SUCCESS,
      payload: { conversationId, userId, readAt },
    });
  });

  socket.on("groupCallStarted", (payload) => {
    const quiet = isInDnd(store.getState().auth.user);
    toast.info(
      `${payload.caller?.username || "Someone"} started a ${payload.callType || "video"} call in "${payload.conversationName}"`,
      {
        autoClose: 10000,
        onClick: () => {
          window.location.assign(`/meet/${payload.code}`);
        },
      },
    );
    if (!quiet) showDesktopNotification(
      `Group call in ${payload.conversationName}`,
      `${payload.caller?.username || "Someone"} started a call. Click to join.`,
      () => window.location.assign(`/meet/${payload.code}`),
    );
  });
};

// Look a user up in what we already know so call messages can show a name.
function nameFor(userId) {
  const state = store.getState();
  const known = [
    state.call.callee,
    state.call.caller,
    ...(state.users?.friends || []),
    ...(state.users?.users || []),
  ].find((u) => u?._id === userId);
  return known?.username || "They";
}

// All 1:1 call signaling. Every handler checks that the message is about the
// CURRENT call, so a late message from an earlier call can't end a new one.
function registerCallEvents(activeSocket, dispatch) {
  const current = () => {
    const { call, auth } = store.getState();
    return {
      call,
      active: isCallActive(call),
      peerId: peerOfCall(call, auth.user?._id)?._id,
    };
  };
  const isPeer = (id) => {
    const { active, peerId } = current();
    return active && peerId === String(id);
  };
  const finishIfPeer = (id, info) => {
    if (isPeer(id)) dispatch(finishCall(info));
  };

  activeSocket.on("incomingCall", ({ signal, from, callType }) => {
    if (current().active) return; // the server already treats us as busy
    const me = store.getState().auth.user;
    dispatch(handleIncomingCall({ signal, from, callee: me, callType }));
  });

  activeSocket.on("callAccepted", ({ signal, from }) => {
    if (isPeer(from?._id)) dispatch(handleCallAccepted({ signal }));
  });

  activeSocket.on("iceCandidate", ({ candidate, from }) =>
    pushCallSignal({ kind: "candidate", from: from?._id, data: candidate }),
  );
  activeSocket.on("signal", ({ signalData, from }) =>
    pushCallSignal({ kind: "description", from: from?._id, data: signalData }),
  );

  activeSocket.on("callRejected", ({ from }) =>
    finishIfPeer(from?._id, { type: "rejected", message: `${nameFor(from?._id)} declined the call.` }),
  );
  activeSocket.on("userBusy", ({ from, reason }) => {
    const label = nameFor(from?._id);
    const message =
      reason === "in_meeting"
        ? `${label} is currently in a meeting.`
        : `${label} is busy on another call.`;
    finishIfPeer(from?._id, { type: "busy", message });
  });

  activeSocket.on("missedCallWhileInMeeting", ({ from, callType }) => {
    toast.info(`${from?.username || "Someone"} tried to ${callType || "voice"} call you while you're in a meeting.`, {
      autoClose: 6000,
    });
  });

  activeSocket.on("callRingingWaiting", ({ to }) => {
    toast.info(`${nameFor(to?._id)} is on another call — ringing (call waiting)…`, {
      autoClose: 4000,
    });
  });

  activeSocket.on("callWaiting", (payload) => {
    dispatch({ type: CALL_WAITING_RECEIVED, payload });
  });

  activeSocket.on("callWaitingEnded", () => {
    dispatch({ type: CALL_WAITING_CLEARED });
  });

  activeSocket.on("callHoldState", ({ from, onHold }) => {
    if (isPeer(from?._id)) {
      dispatch({ type: CALL_HOLD_STATE, payload: { side: "peer", onHold } });
    }
  });

  activeSocket.on("heldCallPromoted", () => {
    dispatch({ type: PROMOTE_HELD_CALL });
  });

  activeSocket.on("callEscalated", ({ code }) => {
    dispatch(finishCall({ type: "escalated", silent: true }));
    toast.info("Switching to group call…");
    window.location.assign(`/meet/${code}?autoJoin=1`);
  });
  activeSocket.on("userOffline", ({ from }) =>
    finishIfPeer(from?._id, {
      type: "offline",
      message: `${nameFor(from?._id)} is offline. They'll see a missed call.`,
    }),
  );

  activeSocket.on("callTimeout", ({ callerId, calleeId }) => {
    const iAmCaller = store.getState().auth.user?._id === callerId;
    finishIfPeer(iAmCaller ? calleeId : callerId, {
      type: "timeout",
      message: "No answer.",
      silent: !iAmCaller,
    });
  });

  activeSocket.on("callEnded", ({ from }) => {
    const { call } = current();
    const myId = store.getState().auth.user?._id;
    const held = call.heldCall;
    const heldPeerId = held
      ? held.caller?._id === myId ? held.callee?._id : held.caller?._id
      : null;
    if (held && heldPeerId && String(from?._id) === String(heldPeerId)) {
      dispatch({ type: CLEAR_HELD_CALL });
      toast.info(`${nameFor(from?._id)} ended the held call.`);
      return;
    }
    if (isPeer(from?._id) && held) {
      toast.info(`${nameFor(from?._id)} ended the call. Resuming held call.`);
      return;
    }
    // A call that was still ringing just disappears; a real call says goodbye.
    finishIfPeer(from?._id, {
      type: "ended",
      message: "Call ended",
      silent: call.isReceivingCall,
    });
  });

  // Answered or declined on another of my devices: stop ringing here.
  activeSocket.on("callHandledElsewhere", ({ from, action }) => {
    const { call } = current();
    if (call.isReceivingCall && call.caller?._id === from?._id) {
      dispatch(finishCall({ type: "elsewhere", silent: true }));
      toast.info(`Call ${action} on another device.`);
    }
  });

  activeSocket.on("callError", ({ message }) => dispatch(finishCall({ type: "error", message })));

  activeSocket.on("callMediaState", ({ from, muted, cameraOff, sharingScreen }) => {
    if (isPeer(from?._id)) dispatch(setPeerMediaState({ muted, cameraOff, sharingScreen }));
  });

  // The socket reconnected in the middle of a call: take our place back.
  activeSocket.on("connect", () => {
    const { call, peerId } = current();
    if (call.isCallInProgress && peerId) activeSocket.emit("callResume", { peerId });
  });
}

export const disconnectSocket = () => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    socketUserId = null;
  }
};

export const joinConversationSocket = (conversationId) => {
  if (socket) socket.emit("joinConversation", conversationId);
};

// `done` is told whether the server accepted the message.
export const sendMessageSocket = (messageData, done = () => {}) => {
  if (!socket || !socket.connected) {
    done({ ok: false, error: "You are offline." });
    return false;
  }
  socket.timeout(15000).emit("sendMessage", messageData, (timedOut, result) =>
    done(timedOut ? { ok: false, error: "The server did not answer." } : result),
  );
  return true;
};

export const sendTypingSignalSocket = (conversationId, isTyping) => {
  if (socket) socket.emit("typing", { conversationId, isTyping });
};

export const forwardMessageSocket = (forwardData) => {
  if (socket && socket.connected) {
    socket.emit("forwardMessage", forwardData);
    return true;
  }
  console.error("[SocketService] Cannot forward message, socket not connected.");
  return false;
};

const emitIfConnected = (event, data) => {
  if (socket && socket.connected) {
    socket.emit(event, data);
    return true;
  }
  return false;
};

export const emitCallUser = (data) => emitIfConnected("callUser", data);
export const emitAnswerCall = (data) => emitIfConnected("answerCall", data);
export const emitCallSignal = (data) => emitIfConnected("signal", data);
export const emitIceCandidate = (data) => emitIfConnected("iceCandidate", data);
export const emitCallMediaState = (data) => emitIfConnected("callMediaState", data);
export const emitCallHoldState = (data) => emitIfConnected("callHoldState", data);
export const emitCallWaitingAccept = (data) => emitIfConnected("callWaitingAccept", data);
export const emitCallWaitingDecline = (data) => emitIfConnected("callWaitingDecline", data);
export const emitCallSwap = (data) => emitIfConnected("callSwap", data);
export const emitEndCall = (data) => emitIfConnected("endCall", data);

export const getSocket = () => {
  if (!socket) {
    throw new Error("Socket not initialized. Call initializeSocket first.");
  }
  return socket;
};

