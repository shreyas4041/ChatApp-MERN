import {
  INITIATE_CALL,
  INCOMING_CALL,
  CALL_ACCEPTED_BY_PEER,
  MY_CALL_ACCEPTED,
  CALL_REJECTED,
  CALL_ENDED,
  SET_LOCAL_STREAM,
  SET_REMOTE_STREAM,
  CLEAR_CALL_STATE,
  SET_CALL_ERROR,
  SET_PEER_SOCKET_ID,
  USER_OFFLINE,
  USER_BUSY,
  CALL_TIMEOUT,
} from "../types";

// Action when user clicks "call" button
export const initiateCallAction =
  (calleeInfo, callerInfo, callType = "video") =>
  (dispatch, getState) => {
    const state = getState();
    if (
      state.call.isCallInProgress ||
      state.call.isReceivingCall ||
      state.call.isMakingCall
    ) {
      return; // Do not dispatch if already busy
    }

    dispatch({
      type: INITIATE_CALL,
      payload: { callee: calleeInfo, caller: callerInfo, callType: callType },
    });
  };

// Action when socket receives 'incomingCall' event
export const handleIncomingCall =
  (payloadFromSocket) => (dispatch, getState) => {
    const state = getState();
    // This check is also in socketService, but defensive here
    if (
      state.call.isCallInProgress ||
      state.call.isReceivingCall ||
      state.call.isMakingCall
    ) {
      console.warn("handleIncomingCall: User already busy, ignoring.");
      // SocketService should have sent 'userBusy' back to caller
      return;
    }
    console.log("Dispatching INCOMING_CALL");
    dispatch({
      type: INCOMING_CALL,
      payload: payloadFromSocket,
    });
  };

// Action when user clicks "accept call"
export const acceptCallAction =
  (callerInfo, answerSignal) => (dispatch, getState) => {
    console.log("Dispatching MY_CALL_ACCEPTED (User clicked Accept)");
    dispatch({ type: MY_CALL_ACCEPTED }); // Signal user action
  };

// Action when socket receives 'callAccepted' event (peer accepted our call)
export const handleCallAccepted = (payloadFromSocket) => (dispatch) => {
  dispatch({
    type: CALL_ACCEPTED_BY_PEER,
    payload: payloadFromSocket,
  });
};

export const handleCallRejected = (dataFromSocket) => (dispatch) => {
  console.log("Dispatching CALL_REJECTED");
  // Dispatch clear state action and potentially show a toast
  dispatch({ type: CALL_REJECTED, payload: dataFromSocket }); // Can use payload for display
  dispatch(clearCallStateAction()); // Ensure cleanup
};

// Action when user clicks "reject call" or peer rejects
export const rejectCallAction = (peerInfo) => (dispatch) => {
  dispatch({ type: CALL_REJECTED, payload: { peer: peerInfo } });
};

// Action when user clicks "end call" or socket receives "callEnded"
export const handleCallEndedSignal = (payloadFromSocket) => (dispatch) => {
  dispatch({ type: CALL_ENDED, payload: payloadFromSocket }); // Can use payload for display
  dispatch(clearCallStateAction()); // Ensure cleanup
};

// New Action: Recipient was offline
export const handleUserOffline = (dataFromSocket) => (dispatch) => {
  console.log("Dispatching USER_OFFLINE");
  dispatch({ type: USER_OFFLINE, payload: dataFromSocket });
  dispatch(clearCallStateAction()); // Ensure cleanup
};

// New Action: Recipient was busy
export const handleUserBusy = (dataFromSocket) => (dispatch) => {
  console.log("Dispatching USER_BUSY");
  dispatch({ type: USER_BUSY, payload: dataFromSocket });
  dispatch(clearCallStateAction()); // Ensure cleanup
};

// New Action: Call timed out (no answer)
export const handleCallTimeout = (dataFromSocket) => (dispatch) => {
  console.log("Dispatching CALL_TIMEOUT");
  dispatch({ type: CALL_TIMEOUT, payload: dataFromSocket });
  dispatch(clearCallStateAction()); // Ensure cleanup
};

export const setLocalStreamAction = (stream) => ({
  type: SET_LOCAL_STREAM,
  payload: stream,
});

export const setRemoteStreamAction = (stream) => ({
  type: SET_REMOTE_STREAM,
  payload: stream,
});

export const clearCallStateAction = () => (dispatch, getState) => {
  const { call } = getState();
  if (call.localStream) {
    call.localStream.getTracks().forEach((track) => track.stop());
  }
  if (call.remoteStream) {
    call.remoteStream.getTracks().forEach((track) => track.stop());
  }
  dispatch({ type: CLEAR_CALL_STATE });
  if (typeof window !== "undefined" && window.queuedIceCandidates) {
    // Access queue via window if using that pattern
    console.log("Clearing queued ICE candidates.");
    window.queuedIceCandidates = []; // Clear the queue
  }
};

export const setCallErrorAction = (errorMessage) => (dispatch) => {
  dispatch({
    type: SET_CALL_ERROR,
    payload: errorMessage,
  });
};

export const setPeerSocketIdAction = (socketId) => ({
  type: SET_PEER_SOCKET_ID,
  payload: socketId,
});
