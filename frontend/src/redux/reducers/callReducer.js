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

const initialState = {
  isCallInProgress: false,
  isReceivingCall: false,
  isMakingCall: false,
  localStream: null,
  remoteStream: null,
  callType: "audio",
  caller: null, // { userId, username, avatar }
  callee: null, // { userId, username, avatar }
  peerSignal: null, // Offer or Answer
  peerSocketId: null, // For direct ICE candidate exchange if needed by simple-peer or custom logic
  callError: null,
  peerInfo: null,
};

export default function callReducer(state = initialState, action) {
  const { type, payload } = action;
  switch (type) {
    case INITIATE_CALL:
      if (state.isCallInProgress || state.isReceivingCall || state.isMakingCall)
        return state;

      return {
        ...state,
        isMakingCall: true,
        callType: payload.callType || "audio",
        caller: payload.caller,
        callee: payload.callee,
        peerInfo: payload.callee,
      };
    case INCOMING_CALL: // Received call offer from peer
      if (state.isCallInProgress || state.isReceivingCall || state.isMakingCall)
        return state;
      return {
        ...state,
        isReceivingCall: true,
        callType: payload.callType || "audio",
        caller: payload.from,
        callee: payload.callee,
        peerInfo: payload.from,
        peerSignal: payload.signal,
      };
    case MY_CALL_ACCEPTED:
      return {
        ...state,
        isReceivingCall: false,
        isCallInProgress: true,
      };
    case CALL_ACCEPTED_BY_PEER: // Peer accepted our call
      if (!state.isMakingCall) {
        console.warn(
          "Received CALL_ACCEPTED_BY_PEER but state is not isMakingCall."
        );
        return state; // Ignore if not waiting for an answer
      }
      return {
        ...state,
        isMakingCall: false,
        isCallInProgress: true,
        peerSignal: payload.signal, // The answer signal from peer
      };
    case SET_LOCAL_STREAM:
      if (state.localStream && state.localStream !== payload) {
        state.localStream.getTracks().forEach((track) => track.stop());
      }
      return { ...state, localStream: payload };
    case SET_REMOTE_STREAM:
      if (state.remoteStream && state.remoteStream !== payload) {
        state.remoteStream.getTracks().forEach((track) => track.stop());
      }
      return { ...state, remoteStream: payload };
    case CALL_REJECTED:
      return {
        ...initialState,
        callError: {
          message: `${payload.from?.username || "Peer"} rejected your call.`,
          type: "rejected",
        },
      };
    case USER_OFFLINE: // Socket received 'userOffline'
      console.log("Reducer: USER_OFFLINE");
      return {
        ...initialState,
        callError: {
          message: `${payload.from?.username || "Peer"} is offline.`,
          type: "offline",
        },
      };
    case USER_BUSY:
      return {
        ...initialState,
        callError: {
          message: `${payload.from?.username || "Peer"} is currently busy.`,
          type: "busy",
        },
      };
    case CALL_TIMEOUT:
      return {
        ...initialState,
        callError: {
          message: `Call to ${state.callee?.username || "peer"} timed out.`,
          type: "timeout",
        },
      };

    case CALL_ENDED:
      // Clean up streams if they are MediaStream objects
      if (state.localStream) {
        state.localStream.getTracks().forEach((track) => track.stop());
      }
      if (state.remoteStream) {
        state.remoteStream.getTracks().forEach((track) => track.stop());
      }
      return { ...initialState }; // Reset call state
    case CLEAR_CALL_STATE:
      if (state.localStream)
        state.localStream.getTracks().forEach((track) => track.stop());
      if (state.remoteStream)
        state.remoteStream.getTracks().forEach((track) => track.stop());
      return { ...initialState };
    case SET_CALL_ERROR:
      return { ...state, callError: payload };

    case SET_PEER_SOCKET_ID:
      return { ...state, peerSocketId: payload };
    default:
      return state;
  }
}
