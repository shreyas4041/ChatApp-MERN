import io from "socket.io-client";
import {
  addTypingUserAction,
  receiveMessage,
  removeTypingUserAction,
} from "../redux/actions/chatActions";
import { updateUserStatus } from "../redux/actions/userActions";
import {
  fetchFriends,
  fetchPendingRequests,
} from "../redux/actions/friendRequestActions";
import store from "../redux/store";
import {
  handleCallAccepted,
  handleCallEndedSignal,
  handleCallRejected,
  handleCallTimeout,
  handleIncomingCall,
  setCallErrorAction,
} from "../redux/actions/callActions";
import { addNotification } from "../redux/actions/notificationActions";
import {
  CLEAR_CONVERSATION_MESSAGES_SUCCESS,
  DELETE_CONVERSATION_SUCCESS,
  DELETE_MESSAGE_SUCCESS,
  MARK_CONVERSATION_AS_READ_SUCCESS,
  MARK_NOTIFICATIONS_AS_READ,
  SOCKET_GROUP_DETAILS_UPDATED,
} from "../redux/types";

let socket;
const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:8080";
// const SOCKET_URL = "http://192.168.3.34:8080" || "http://localhost:8080";

let queuedIceCandidates = [];
// const getPeerConnection = () => {
//   return window.currentPeerConnection;
// };

export const initializeSocket = (dispatch, userId) => {
  if (socket && socket.connected) {
    socket.emit("userOnline", userId);
    return;
  }

  const token = localStorage.getItem("token");
  socket = io(SOCKET_URL, { query: { userId, token } });

  socket.on("connect", () => {
    if (userId) {
      socket.emit("userOnline", userId);
      socket.emit("joinUserRoom", userId);
    }
  });

  socket.on("newMessage", (message) => {
    console.log("New message received from socket:", message);
    dispatch(receiveMessage(message));
  });

  socket.on("messageUpdated", (message) => {
    console.log("Message updated from socket:", message);
    dispatch({ type: "UPDATE_MESSAGE_SUCCESS", payload: { message } });
  });

  socket.on("userStatusChanged", (statusData) => {
    dispatch(updateUserStatus(statusData));
  });

  socket.on("messageError", (error) => {
    console.error("Socket Message Error:", error);
  });

  socket.on("disconnect", (reason) => {
    console.log("Socket disconnected:", reason);
  });

  socket.on("connect_error", (err) => {
    console.error("Socket connection error:", err.message);
  });
  
  socket.on("disconnect", (reason) => {
    console.log("Socket disconnected:", reason);
  });
  
  socket.on("authError", (err) => {
    console.error("Socket auth error:", err);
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

  // socket.on("incomingCall", ({ signal, from, callerId }) => {
  //   console.log("Incoming call from:", from, "Signal:", signal);
  //   const currentUser = store.getState().auth.user;
  //   dispatch(handleIncomingCall({ signal, from, callee: currentUser }));
  // });
  socket.on("incomingCall", ({ signal, from, callType }) => {
    console.log("Socket received 'incomingCall'. Signal:", signal);
    const state = store.getState();

    if (
      state.call.isCallInProgress ||
      state.call.isReceivingCall ||
      state.call.isMakingCall
    ) {
      console.log(
        `User ${state.auth.user?._id} is busy, emitting 'userBusy' to caller ${from._id}.`
      );

      socket.emit("userBusy", {
        to: from._id,
        from: {
          _id: state.auth.user?._id,
          username: state.auth.user?.username,
        },
      });
      return;
    }

    const currentUser = state.auth.user;

    dispatch(
      handleIncomingCall({
        signal,
        from: from,
        callee: currentUser,
        callType: callType || "audio",
      })
    );
  });

  socket.on("callAccepted", ({ signal, from }) => {
    console.log("Call accepted by:", from, "Signal:", signal);
    dispatch(handleCallAccepted({ signal, from }));
  });

  socket.on("iceCandidate", ({ candidate, from }) => {
    console.log("Socket received ICE candidate from:", from);
    const currentPc =
      typeof window !== "undefined" ? window.currentPeerConnection : null; // Get PC instance

    if (
      currentPc &&
      currentPc.remoteDescription &&
      currentPc.signalingState !== "closed" &&
      currentPc.iceConnectionState !== "closed"
    ) {
      try {
        currentPc
          .addIceCandidate(new RTCIceCandidate(candidate))
          .catch((e) => console.error("Error adding ICE candidate", e));
      } catch (e) {
        console.error("Error adding ICE candidate:", e);
      }
    } else {
      console.log("PC not ready for ICE candidate, queueing.");
      processQueuedIceCandidates(candidate);
    }
  });

  socket.on("callRejected", ({ from }) => {
    console.log("Call rejected by peer:", from);
    dispatch(handleCallRejected({ from }));
  });

  socket.on("userBusy", ({ from }) => {
    console.log("User is busy:", from);
    dispatch(handleCallEndedSignal({ from }));
  });

  socket.on("callEnded", ({ from }) => {
    console.log("Call ended by peer:", from);
    dispatch(handleCallEndedSignal());
  });

  socket.on("callTimeout", ({ from }) => {
    console.log("Socket received 'callTimeout' from backend or peer:", from);
    dispatch(handleCallTimeout({ from }));
  });

  socket.on("callError", ({ message }) => {
    console.error("Call Error:", message);
    dispatch(setCallErrorAction(message));
  });

  socket.on("newNotification", (notification) => {
    dispatch(addNotification(notification));
  });

  socket.on("conversationCleared", ({ conversationId }) => {
    dispatch({
      type: CLEAR_CONVERSATION_MESSAGES_SUCCESS,
      payload: { conversationId },
    });
  });
  socket.on("messageDeleted", ({ messageId, conversationId }) => {
    dispatch({
      type: DELETE_MESSAGE_SUCCESS,
      payload: { messageId, conversationId },
    });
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
      `Notifications marked as read: ${
        notificationId || "all"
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

  socket.on("conversationRead", ({ conversationId, userId }) => {
    console.log(`Received conversationRead for conversation ${conversationId} by user ${userId}`);
    const currentUserId = store.getState().auth.user?._id;
    if (userId !== currentUserId) {
      dispatch({
        type: MARK_CONVERSATION_AS_READ_SUCCESS,
        payload: { conversationId, userId },
      });
    }
  });
  socket.on("messageRead", ({ messageId, userId, conversationId }) => {
    console.log(`Message ${messageId} read by user ${userId}`);
  });
};

export const processQueuedIceCandidates = (candidateOrPc) => {
  if (candidateOrPc && candidateOrPc.addIceCandidate) {
    const pc = candidateOrPc;
    console.log("Attempting to process queued ICE candidates with PC.");
    if (
      !pc.remoteDescription ||
      pc.signalingState === "closed" ||
      pc.iceConnectionState === "closed"
    ) {
      console.warn(
        "PC not ready for processing candidates, remote description missing or PC closed."
      );
      return;
    }
    console.log(
      "Processing queued ICE candidates. Queue size:",
      queuedIceCandidates.length
    );
    while (queuedIceCandidates.length > 0) {
      const candidate = queuedIceCandidates.shift();
      if (candidate) {
        try {
          pc.addIceCandidate(new RTCIceCandidate(candidate)).catch((e) =>
            console.error("Error adding queued ICE candidate", e)
          );
        } catch (e) {
          console.error("Error adding queued ICE candidate:", e);
        }
      }
    }
  } else if (candidateOrPc) {
    const candidate = candidateOrPc;
    console.log(
      "Candidate received, PC not ready. Queueing candidate.",
      candidate
    );
    queuedIceCandidates.push(candidate);
  } else {
    console.warn("processQueuedIceCandidates called with invalid argument.");
  }
};
export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
    console.log("Socket disconnected manually.");
  }
};

export const joinConversationSocket = (conversationId) => {
  if (socket) socket.emit("joinConversation", conversationId);
};

export const sendMessageSocket = (messageData) => {
  if (socket && socket.connected) {
    console.log("Sending message via socket:", messageData);
    socket.emit("sendMessage", messageData);
  } else {
    console.error("Socket not connected. Cannot send message.");
  }
};

export const sendTypingSignalSocket = (conversationId, isTyping) => {
  if (socket) socket.emit("typing", { conversationId, isTyping });
};

export const forwardMessageSocket = (forwardData) => {
  if (socket && socket.connected) {
    socket.emit("forwardMessage", forwardData);
    console.log("[SocketService] Emitted 'forwardMessage':", forwardData);
  } else {
    console.error(
      "[SocketService] Cannot forward message, socket not connected."
    );
  }
};

export const emitCallUser = (data) => {
  if (socket && socket.connected) {
    socket.emit("callUser", data);
  }
};
export const emitAnswerCall = (data) => {
  if (socket && socket.connected) {
    socket.emit("answerCall", data);
  }
};

export const emitIceCandidate = (data) => {
  if (socket && socket.connected) {
    socket.emit("iceCandidate", data);
  }
};

export const emitEndCall = (data) => {
  if (socket && socket.connected) {
    socket.emit("endCall", data);
  }
};

export const emitRejectCall = (data) => {
  if (socket && socket.connected) {
    socket.emit("callRejected", data);
  }
};

export const emitSaveCallHistory = (data) => {
  if (socket && socket.connected) {
    socket.emit("saveCallHistory", data);
  }
};

export const getSocket = () => {
  if (!socket) {
    throw new Error("Socket not initialized. Call initializeSocket first.");
  }
  return socket;
};

export { queuedIceCandidates };
