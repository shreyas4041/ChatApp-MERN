import { toast } from "react-toastify";
import api from "../../api";
import {
  INITIATE_CALL,
  INCOMING_CALL,
  CALL_ACCEPTED_BY_PEER,
  MY_CALL_ACCEPTED,
  CALL_FINISHED,
  CLEAR_CALL_STATE,
  SET_PEER_MEDIA_STATE,
} from "../types";
import { isCallActive, peerOfCall, resetCallSignals } from "../../services/callSignaling";

// User presses a call button.
export const initiateCallAction =
  (calleeInfo, callerInfo, callType = "video") =>
  (dispatch, getState) => {
    if (isCallActive(getState().call)) {
      toast.warning("You're already in a call.");
      return;
    }
    if (!calleeInfo?._id) return;
    resetCallSignals();
    dispatch({
      type: INITIATE_CALL,
      payload: { callee: calleeInfo, caller: callerInfo, callType },
    });
  };

// Socket: someone is calling us.
export const handleIncomingCall = (payload) => (dispatch, getState) => {
  if (isCallActive(getState().call)) return;
  resetCallSignals(); // anything buffered belongs to an older call
  dispatch({ type: INCOMING_CALL, payload });
};

export const acceptCallAction = () => ({ type: MY_CALL_ACCEPTED });

export const handleCallAccepted = (payload) => ({
  type: CALL_ACCEPTED_BY_PEER,
  payload,
});

/**
 * Ends the current call in the UI.
 *   info: { type, message, silent? }  silent = close without an end card
 */
export const finishCall =
  (info = { type: "ended", message: "Call ended" }) =>
  (dispatch, getState) => {
    const { call, auth } = getState();
    if (!isCallActive(call)) return;
    resetCallSignals();
    dispatch({
      type: CALL_FINISHED,
      payload: {
        ...info,
        peer: peerOfCall(call, auth.user?._id),
        callType: call.callType,
      },
    });
  };

export const setCallErrorAction = (message) =>
  finishCall({ type: "error", message: message?.message || message });

export const clearCallStateAction = () => (dispatch) => {
  resetCallSignals();
  dispatch({ type: CLEAR_CALL_STATE });
};

export const setPeerMediaState = (media) => ({
  type: SET_PEER_MEDIA_STATE,
  payload: media,
});

// STUN/TURN servers come from the backend so TURN can be configured there.
const FALLBACK_ICE = [{ urls: "stun:stun.l.google.com:19302" }];
export const fetchIceServers = () => async () => {
  try {
    const res = await api.get("/calls/ice-servers");
    return res.data.iceServers?.length ? res.data.iceServers : FALLBACK_ICE;
  } catch (e) {
    return FALLBACK_ICE;
  }
};
