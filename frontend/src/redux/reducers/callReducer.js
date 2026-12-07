import {
  INITIATE_CALL,
  INCOMING_CALL,
  CALL_ACCEPTED_BY_PEER,
  MY_CALL_ACCEPTED,
  CALL_FINISHED,
  CLEAR_CALL_STATE,
  SET_PEER_MEDIA_STATE,
  CALL_HOLD_STATE,
  CALL_WAITING_RECEIVED,
  CALL_WAITING_CLEARED,
  ACCEPT_WAITING_CALL,
  SWAP_HELD_CALL,
  PROMOTE_HELD_CALL,
  CLEAR_HELD_CALL,
  LOGOUT,
} from "../types";

const initialState = {
  attemptId: 0,
  isMakingCall: false,
  isReceivingCall: false,
  isCallInProgress: false,
  callType: "audio",
  caller: null,
  callee: null,
  offer: null,
  answer: null,
  peerMedia: { muted: false, cameraOff: true, sharingScreen: false },
  onHold: false,
  peerOnHold: false,
  waitingCall: null, // { callId, from, callType, signal }
  heldCall: null, // { caller, callee, callType }
  endInfo: null,
};

const isActive = (s) => s.isMakingCall || s.isReceivingCall || s.isCallInProgress;

export default function callReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case INITIATE_CALL:
      if (isActive(state)) return state;
      return {
        ...initialState,
        attemptId: state.attemptId + 1,
        isMakingCall: true,
        callType: payload.callType || "audio",
        caller: payload.caller,
        callee: payload.callee,
      };

    case INCOMING_CALL:
      if (isActive(state)) return state;
      return {
        ...initialState,
        attemptId: state.attemptId + 1,
        isReceivingCall: true,
        callType: payload.callType || "audio",
        caller: payload.from,
        callee: payload.callee,
        offer: payload.signal,
      };

    case MY_CALL_ACCEPTED:
      if (!state.isReceivingCall) return state;
      return { ...state, isReceivingCall: false, isCallInProgress: true };

    case CALL_ACCEPTED_BY_PEER:
      if (!state.isMakingCall) return state;
      return { ...state, isMakingCall: false, isCallInProgress: true, answer: payload.signal };

    case CALL_HOLD_STATE:
      if (!isActive(state)) return state;
      return {
        ...state,
        ...(payload.side === "local"
          ? { onHold: Boolean(payload.onHold) }
          : { peerOnHold: Boolean(payload.onHold) }),
      };

    case CALL_WAITING_RECEIVED:
      if (!isActive(state)) return state;
      return { ...state, waitingCall: payload };

    case CALL_WAITING_CLEARED:
      return { ...state, waitingCall: null };

    case ACCEPT_WAITING_CALL: {
      if (!state.waitingCall) return state;
      const w = state.waitingCall;
      return {
        ...state,
        heldCall: {
          caller: state.caller,
          callee: state.callee,
          callType: state.callType,
        },
        isMakingCall: false,
        isReceivingCall: false,
        isCallInProgress: true,
        callType: w.callType || "audio",
        caller: w.from,
        callee: payload.me,
        offer: w.signal,
        answer: null,
        onHold: false,
        peerOnHold: false,
        peerMedia: { muted: false, cameraOff: true, sharingScreen: false },
        waitingCall: null,
      };
    }

    case SWAP_HELD_CALL: {
      if (!state.heldCall) return state;
      return {
        ...state,
        caller: state.heldCall.caller,
        callee: state.heldCall.callee,
        callType: state.heldCall.callType,
        heldCall: {
          caller: state.caller,
          callee: state.callee,
          callType: state.callType,
        },
        onHold: false,
        peerOnHold: false,
      };
    }

    case PROMOTE_HELD_CALL: {
      if (!state.heldCall) return state;
      return {
        ...state,
        isMakingCall: false,
        isReceivingCall: false,
        isCallInProgress: true,
        caller: state.heldCall.caller,
        callee: state.heldCall.callee,
        callType: state.heldCall.callType,
        heldCall: null,
        onHold: false,
        peerOnHold: false,
      };
    }

    case CLEAR_HELD_CALL:
      return state.heldCall ? { ...state, heldCall: null } : state;

    case CALL_FINISHED: {
      if (!isActive(state)) return state;
      return {
        ...initialState,
        attemptId: state.attemptId,
        endInfo: payload.silent ? null : payload,
      };
    }

    case SET_PEER_MEDIA_STATE:
      return isActive(state) ? { ...state, peerMedia: { ...state.peerMedia, ...payload } } : state;

    case CLEAR_CALL_STATE:
    case LOGOUT:
      return { ...initialState, attemptId: state.attemptId };

    default:
      return state;
  }
}
