import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import api from "../api";
import {
  acceptCallAction,
  fetchIceServers,
  finishCall,
} from "../redux/actions/callActions";
import {
  ACCEPT_WAITING_CALL,
  CALL_HOLD_STATE,
  CALL_WAITING_CLEARED,
  PROMOTE_HELD_CALL,
  SWAP_HELD_CALL,
} from "../redux/types";
import {
  emitAnswerCall,
  emitCallHoldState,
  emitCallMediaState,
  emitCallSignal,
  emitCallSwap,
  emitCallUser,
  emitCallWaitingAccept,
  emitCallWaitingDecline,
  emitEndCall,
  emitIceCandidate,
} from "../services/socketService";
import {
  isCallActive,
  peerOfCall,
  resetCallSignals,
  subscribeCallSignals,
} from "../services/callSignaling";
import { createBlurredVideoTrack } from "../utils/backgroundBlur";
import { createCallRecorder, uploadRecordingToVault } from "../utils/callRecorder";

const CONNECT_TIMEOUT_MS = 30000; // answered, but media never connects
const RECONNECT_AFTER_MS = 4000; // "disconnected" this long => ICE restart
const GIVE_UP_AFTER_MS = 25000; // still broken => end the call

const NO_MEDIA = { muted: false, cameraOff: true, sharingScreen: false };

// Turn getUserMedia errors into something a person can act on.
const mediaErrorMessage = (err) => {
  if (!navigator.mediaDevices?.getUserMedia) {
    return "Calls need a secure (HTTPS or localhost) page to use your microphone.";
  }
  switch (err?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone permission was blocked. Allow it in your browser's address bar and call again.";
    case "NotFoundError":
      return "No microphone was found on this device.";
    case "NotReadableError":
      return "Your microphone is being used by another app.";
    default:
      return "Couldn't access your microphone.";
  }
};

/**
 * Runs the WebRTC side of a 1:1 call, driven by the Redux call state.
 *
 * Each step happens exactly once per call:
 *   caller: get media -> offer -> callUser ... apply answer when it arrives
 *   callee: (on Accept) get media -> apply offer -> answer -> answerCall
 * ICE candidates and ICE-restart messages arrive through callSignaling.
 *
 * `sessionRef` is bumped on every cleanup; async steps check it and abandon
 * their work if the call they belong to is already gone.
 */
export default function useCallEngine() {
  const dispatch = useDispatch();
  const call = useSelector((state) => state.call);
  const currentUser = useSelector((state) => state.auth.user);
  const active = isCallActive(call);
  const peer = active ? peerOfCall(call, currentUser?._id) : null;

  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [media, setMedia] = useState(NO_MEDIA);
  const [status, setStatus] = useState("idle"); // preparing|ringing|connecting|connected|reconnecting
  const [duration, setDuration] = useState(0);
  const [notice, setNotice] = useState(""); // non-fatal problems
  const [hasMic, setHasMic] = useState(false);
  const [blurEnabled, setBlurEnabled] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [selectedDevices, setSelectedDevices] = useState({ audioInput: "", videoInput: "" });

  const sessionRef = useRef(0);
  const pcRef = useRef(null);
  const peerIdRef = useRef(null);
  const isCallerRef = useRef(false);
  const answerAppliedRef = useRef(false);
  const pendingRemoteRef = useRef([]); // candidates waiting for remoteDescription
  const audioSenderRef = useRef(null);
  const videoSenderRef = useRef(null);
  const remoteIncomingRef = useRef(null);
  const heldPcRef = useRef(null);
  const heldPeerIdRef = useRef(null);
  const heldAudioSenderRef = useRef(null);
  const heldVideoSenderRef = useRef(null);
  const heldRemoteStreamRef = useRef(null);
  const heldRemoteIncomingRef = useRef(null);
  const heldUnsubscribeRef = useRef(null);
  const micTrackRef = useRef(null);
  const cameraTrackRef = useRef(null);
  const blurredTrackRef = useRef(null);
  const blurStopRef = useRef(null);
  const screenTrackRef = useRef(null);
  const recorderRef = useRef(null);
  const mediaRef = useRef(NO_MEDIA);
  const unsubscribeRef = useRef(null);
  const timersRef = useRef({});
  const startedAttemptRef = useRef(0);

  const updateMedia = useCallback((patch) => {
    mediaRef.current = { ...mediaRef.current, ...patch };
    setMedia(mediaRef.current);
  }, []);

  const clearTimer = (name) => {
    clearTimeout(timersRef.current[name]);
    delete timersRef.current[name];
  };

  const refreshPreview = useCallback(() => {
    const video =
      screenTrackRef.current ||
      (!mediaRef.current.cameraOff ? blurredTrackRef.current || cameraTrackRef.current : null);
    setLocalStream(video ? new MediaStream([video]) : null);
  }, []);

  const closeHeldPc = useCallback(() => {
    heldUnsubscribeRef.current?.();
    heldUnsubscribeRef.current = null;
    if (heldPcRef.current) {
      heldPcRef.current.onicecandidate = null;
      heldPcRef.current.ontrack = null;
      heldPcRef.current.onconnectionstatechange = null;
      heldPcRef.current.close();
      heldPcRef.current = null;
    }
    heldPeerIdRef.current = null;
    heldAudioSenderRef.current = null;
    heldVideoSenderRef.current = null;
    heldRemoteStreamRef.current = null;
    heldRemoteIncomingRef.current = null;
  }, []);

  // Release camera, microphone, screen capture and the connection.
  const cleanup = useCallback(() => {
    sessionRef.current += 1;
    Object.keys(timersRef.current).forEach(clearTimer);
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
    closeHeldPc();
    blurStopRef.current?.();
    blurStopRef.current = null;
    blurredTrackRef.current = null;
    setBlurEnabled(false);
    if (recorderRef.current) {
      const rec = recorderRef.current;
      recorderRef.current = null;
      setRecording(false);
      rec
        .stopAndDownload({ autoDownload: true })
        .then((res) => {
          if (res?.blob) {
            uploadRecordingToVault({
              blob: res.blob,
              title: "Call recording",
              sourceType: "call",
              duration: res.duration || 0,
            }).catch(() => {});
          }
        })
        .catch(() => {});
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    [micTrackRef, cameraTrackRef, screenTrackRef].forEach((ref) => {
      if (ref.current) {
        ref.current.onended = null;
        ref.current.stop();
        ref.current = null;
      }
    });
    audioSenderRef.current = null;
    videoSenderRef.current = null;
    remoteIncomingRef.current = null;
    peerIdRef.current = null;
    answerAppliedRef.current = false;
    pendingRemoteRef.current = [];
    mediaRef.current = NO_MEDIA;
    setMedia(NO_MEDIA);
    setLocalStream(null);
    setRemoteStream(null);
    setStatus("idle");
    setDuration(0);
    setNotice("");
  }, [closeHeldPc]);

  // End the call because something went wrong on this side.
  const fail = useCallback(
    (message, type = "error") => {
      if (peerIdRef.current) emitEndCall({ to: peerIdRef.current });
      dispatch(finishCall({ type, message }));
    },
    [dispatch],
  );

  // ---------- media ----------
  const acquireMedia = useCallback(
    async (wantVideo, session) => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error(mediaErrorMessage());
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: wantVideo,
        });
      } catch (err) {
        if (!wantVideo) throw new Error(mediaErrorMessage(err));
        // The camera failed: carry on with voice only.
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          setNotice("Camera unavailable: continuing with audio only.");
        } catch (audioErr) {
          throw new Error(mediaErrorMessage(audioErr));
        }
      }
      if (session !== sessionRef.current) {
        stream.getTracks().forEach((t) => t.stop()); // call ended meanwhile
        return false;
      }
      micTrackRef.current = stream.getAudioTracks()[0] || null;
      cameraTrackRef.current = stream.getVideoTracks()[0] || null;
      setHasMic(Boolean(micTrackRef.current));
      updateMedia({ muted: false, cameraOff: !cameraTrackRef.current, sharingScreen: false });
      refreshPreview();
      return true;
    },
    [refreshPreview, updateMedia],
  );

  // ---------- connection ----------
  const restartIce = useCallback(async () => {
    const pc = pcRef.current;
    // Only the caller restarts, so both sides never offer at once.
    if (!pc || !isCallerRef.current || pc.signalingState !== "stable") return;
    try {
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      emitCallSignal({ to: peerIdRef.current, signalData: pc.localDescription });
    } catch (err) {
      console.error("ICE restart failed:", err);
    }
  }, []);

  const watchConnection = useCallback(
    (pc) => {
      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === "connected") {
          ["connect", "restart", "giveUp"].forEach(clearTimer);
          setStatus("connected");
        } else if (state === "disconnected" || state === "failed") {
          setStatus("reconnecting");
          if (!timersRef.current.restart) {
            timersRef.current.restart = setTimeout(
              () => {
                delete timersRef.current.restart;
                restartIce();
              },
              state === "failed" ? 0 : RECONNECT_AFTER_MS,
            );
          }
          if (!timersRef.current.giveUp) {
            timersRef.current.giveUp = setTimeout(
              () => fail("The connection was lost.", "connection_lost"),
              GIVE_UP_AFTER_MS,
            );
          }
        }
      };
    },
    [fail, restartIce],
  );

  const addRemoteCandidate = (pc, candidate) =>
    pc.addIceCandidate(candidate).catch((e) => console.warn("ICE candidate rejected:", e.message));

  const flushRemoteCandidates = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc?.remoteDescription) return;
    const queued = pendingRemoteRef.current.splice(0);
    for (const candidate of queued) await addRemoteCandidate(pc, candidate);
  }, []);

  // Builds the peer connection and starts listening for the peer's messages.
  // Local candidates are held until `release()` (after our offer/answer is sent).
  const createPeer = useCallback(
    async (peerId, session) => {
      const iceServers = await dispatch(fetchIceServers());
      if (session !== sessionRef.current) return null;

      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      let released = false;
      const held = [];
      pc.onicecandidate = ({ candidate }) => {
        if (!candidate) return;
        if (released) emitIceCandidate({ to: peerId, candidate });
        else held.push(candidate);
      };

      const incoming = new MediaStream();
      pc.ontrack = ({ track }) => {
        incoming.addTrack(track);
        const stream = new MediaStream(incoming.getTracks());
        if (pcRef.current === pc) setRemoteStream(stream);
        else if (heldPcRef.current === pc) heldRemoteStreamRef.current = stream;
      };

      watchConnection(pc);

      const unsub = subscribeCallSignals(async (message) => {
        if (message.from !== peerId || (pcRef.current !== pc && heldPcRef.current !== pc)) return;
        if (message.kind === "candidate") {
          if (pc.remoteDescription) addRemoteCandidate(pc, message.data);
          else if (pcRef.current === pc) pendingRemoteRef.current.push(message.data);
          return;
        }
        // ICE restart offer (callee side) or its answer (caller side).
        try {
          if (message.data.type === "offer" && !isCallerRef.current) {
            await pc.setRemoteDescription(message.data);
            await pc.setLocalDescription(await pc.createAnswer());
            emitCallSignal({ to: peerId, signalData: pc.localDescription });
          } else if (message.data.type === "answer" && pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(message.data);
          }
        } catch (err) {
          // A stale renegotiation message must never kill a working call.
          console.warn("Ignoring renegotiation message:", err.message);
        }
      });
      unsubscribeRef.current = unsub;

      return {
        pc,
        unsub,
        release: () => {
          released = true;
          held.splice(0).forEach((candidate) => emitIceCandidate({ to: peerId, candidate }));
        },
      };
    },
    [dispatch, watchConnection],
  );

  // ---------- caller ----------
  const startOutgoing = useCallback(
    async (peerId, wantVideo) => {
      cleanup();
      const session = sessionRef.current;
      peerIdRef.current = peerId;
      isCallerRef.current = true;
      setStatus("preparing");
      try {
        if (!(await acquireMedia(wantVideo, session))) return;
        const peerSetup = await createPeer(peerId, session);
        if (!peerSetup) return;
        const { pc, release } = peerSetup;

        // Both kinds up front and two-way, so camera and screen share are
        // only ever replaceTrack() calls.
        const audio = pc.addTransceiver(micTrackRef.current || "audio", { direction: "sendrecv" });
        audioSenderRef.current = audio.sender;
        const video = pc.addTransceiver("video", { direction: "sendrecv" });
        videoSenderRef.current = video.sender;
        if (cameraTrackRef.current) await video.sender.replaceTrack(cameraTrackRef.current);

        await pc.setLocalDescription(await pc.createOffer());
        if (session !== sessionRef.current) return;

        const sent = emitCallUser({
          userToCallId: peerId,
          signalData: pc.localDescription,
          callType: wantVideo ? "video" : "audio",
        });
        if (!sent) {
          dispatch(finishCall({ type: "error", message: "You're offline. Check your connection." }));
          return;
        }
        release();
        setStatus("ringing");
      } catch (err) {
        if (session !== sessionRef.current) return;
        console.error("Could not start call:", err);
        dispatch(finishCall({ type: "error", message: err.message || "Couldn't start the call." }));
      }
    },
    [acquireMedia, cleanup, createPeer, dispatch],
  );

  // ---------- callee ----------
  const accept = useCallback(async () => {
    if (!call.isReceivingCall || !call.offer || !peer?._id) return;
    const offer = call.offer;
    const wantVideo = call.callType === "video";
    const peerId = peer._id;

    cleanup();
    const session = sessionRef.current;
    peerIdRef.current = peerId;
    isCallerRef.current = false;
    startedAttemptRef.current = call.attemptId;
    setStatus("preparing");
    dispatch(acceptCallAction()); // stops the ringing immediately

    try {
      if (!(await acquireMedia(wantVideo, session))) return;
      const peerSetup = await createPeer(peerId, session);
      if (!peerSetup) return;
      const { pc, release } = peerSetup;

      await pc.setRemoteDescription(offer);
      // Use the transceivers the OFFER created: the browser does not reuse
      // ones made in advance, so tracks on those would reach nobody.
      for (const transceiver of pc.getTransceivers()) {
        const kind = transceiver.receiver.track?.kind;
        transceiver.direction = "sendrecv";
        if (kind === "audio") {
          audioSenderRef.current = transceiver.sender;
          if (micTrackRef.current) await transceiver.sender.replaceTrack(micTrackRef.current);
        } else if (kind === "video") {
          videoSenderRef.current = transceiver.sender;
          if (cameraTrackRef.current) await transceiver.sender.replaceTrack(cameraTrackRef.current);
        }
      }
      await flushRemoteCandidates();
      await pc.setLocalDescription(await pc.createAnswer());
      if (session !== sessionRef.current) return;

      if (!emitAnswerCall({ to: peerId, signalData: pc.localDescription })) {
        fail("You're offline. Check your connection.");
        return;
      }
      release();
      setStatus("connecting");
      timersRef.current.connect = setTimeout(
        () => fail("Couldn't connect. A firewall or network may be blocking the call.", "connect_timeout"),
        CONNECT_TIMEOUT_MS,
      );
    } catch (err) {
      if (session !== sessionRef.current) return;
      console.error("Could not answer call:", err);
      fail(err.message || "Couldn't answer the call.");
    }
  }, [call, peer, acquireMedia, cleanup, createPeer, dispatch, fail, flushRemoteCandidates]);

  // Start an outgoing call exactly once per attempt.
  useEffect(() => {
    if (!call.isMakingCall || startedAttemptRef.current === call.attemptId || !peer?._id) return;
    startedAttemptRef.current = call.attemptId;
    startOutgoing(peer._id, call.callType === "video");
  }, [call.isMakingCall, call.attemptId, call.callType, peer?._id, startOutgoing]);

  // Apply the callee's answer exactly once.
  useEffect(() => {
    const pc = pcRef.current;
    if (!call.answer || !pc || !isCallerRef.current || answerAppliedRef.current) return;
    answerAppliedRef.current = true;
    const session = sessionRef.current;
    setStatus("connecting");
    timersRef.current.connect = setTimeout(
      () => fail("Couldn't connect. A firewall or network may be blocking the call.", "connect_timeout"),
      CONNECT_TIMEOUT_MS,
    );
    pc.setRemoteDescription(call.answer)
      .then(() => {
        // The connection may already be up by now.
        if (pc.connectionState === "connected") clearTimer("connect");
        return flushRemoteCandidates();
      })
      .catch((err) => {
        if (session !== sessionRef.current) return;
        console.error("Could not apply the answer:", err);
        fail("Couldn't connect the call.");
      });
  }, [call.answer, fail, flushRemoteCandidates]);

  // The call is over (any reason): free everything.
  useEffect(() => {
    if (!active) cleanup();
  }, [active, cleanup]);

  useEffect(() => () => cleanup(), [cleanup]);

  // Closing or reloading the tab hangs up.
  useEffect(() => {
    if (!active) return undefined;
    const onUnload = () => {
      if (peerIdRef.current) emitEndCall({ to: peerIdRef.current });
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [active]);

  // Call timer: runs from the first time media is connected.
  const timing = status === "connected" || status === "reconnecting";
  useEffect(() => {
    if (!timing) return undefined;
    const id = setInterval(() => setDuration((d) => d + 1), 1000);
    return () => clearInterval(id);
  }, [timing]);

  // Keep the other side's indicators (muted / camera / sharing) up to date.
  useEffect(() => {
    if (call.isCallInProgress) emitCallMediaState(media);
  }, [call.isCallInProgress, status, media]);

  // ---------- controls ----------
  const syncSenders = useCallback((aSender, vSender, paused) => {
    const activeVideo =
      screenTrackRef.current ||
      (!mediaRef.current.cameraOff ? blurredTrackRef.current || cameraTrackRef.current : null);
    aSender?.replaceTrack(paused ? null : micTrackRef.current).catch(() => {});
    vSender?.replaceTrack(paused ? null : activeVideo).catch(() => {});
  }, []);

  const promoteHeldIntoActive = useCallback(() => {
    if (!heldPcRef.current) return;
    unsubscribeRef.current?.();
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
    }
    pcRef.current = heldPcRef.current;
    peerIdRef.current = heldPeerIdRef.current;
    audioSenderRef.current = heldAudioSenderRef.current;
    videoSenderRef.current = heldVideoSenderRef.current;
    unsubscribeRef.current = heldUnsubscribeRef.current;
    setRemoteStream(heldRemoteStreamRef.current);
    syncSenders(audioSenderRef.current, videoSenderRef.current, false);
    setStatus("connected");

    heldPcRef.current = null;
    heldPeerIdRef.current = null;
    heldAudioSenderRef.current = null;
    heldVideoSenderRef.current = null;
    heldRemoteStreamRef.current = null;
    heldUnsubscribeRef.current = null;
  }, [syncSenders]);

  // Keep held peerConnection aligned with Redux (when held call hangs up or promotes).
  useEffect(() => {
    if (!call.heldCall && heldPcRef.current) {
      if (peer?._id && peer._id === heldPeerIdRef.current) {
        promoteHeldIntoActive();
      } else {
        closeHeldPc();
      }
    }
  }, [call.heldCall, peer?._id, closeHeldPc, promoteHeldIntoActive]);

  const hangUp = useCallback(() => {
    if (peer?._id) emitEndCall({ to: peer._id });
    resetCallSignals();
    if (call.heldCall) {
      promoteHeldIntoActive();
      dispatch({ type: PROMOTE_HELD_CALL });
      return;
    }
    dispatch(finishCall({ type: "ended", message: "Call ended", silent: true }));
  }, [call.heldCall, dispatch, peer?._id, promoteHeldIntoActive]);

  const toggleHold = useCallback(() => {
    const nextHold = !call.onHold;
    syncSenders(audioSenderRef.current, videoSenderRef.current, nextHold);
    emitCallHoldState({ onHold: nextHold });
    dispatch({ type: CALL_HOLD_STATE, payload: { side: "local", onHold: nextHold } });
  }, [call.onHold, dispatch, syncSenders]);

  const acceptWaitingCall = useCallback(async () => {
    const waiting = call.waitingCall;
    if (!waiting?.from?._id || !waiting.signal) return;
    const session = sessionRef.current;

    // Park current active call onto held refs and silence outgoing tracks to them
    syncSenders(audioSenderRef.current, videoSenderRef.current, true);
    closeHeldPc();
    heldPcRef.current = pcRef.current;
    heldPeerIdRef.current = peerIdRef.current;
    heldAudioSenderRef.current = audioSenderRef.current;
    heldVideoSenderRef.current = videoSenderRef.current;
    heldRemoteStreamRef.current = remoteStream;
    heldUnsubscribeRef.current = unsubscribeRef.current;

    pcRef.current = null;
    audioSenderRef.current = null;
    videoSenderRef.current = null;
    unsubscribeRef.current = null;
    setRemoteStream(null);

    const newPeerId = waiting.from._id;
    peerIdRef.current = newPeerId;
    isCallerRef.current = false;
    pendingRemoteRef.current = [];
    dispatch({ type: ACCEPT_WAITING_CALL, payload: { me: currentUser } });

    try {
      const wantVideo = waiting.callType === "video";
      if (!micTrackRef.current || (wantVideo && !cameraTrackRef.current)) {
        await acquireMedia(wantVideo, session);
      }
      const peerSetup = await createPeer(newPeerId, session);
      if (!peerSetup) return;
      const { pc, release } = peerSetup;

      await pc.setRemoteDescription(waiting.signal);
      for (const transceiver of pc.getTransceivers()) {
        const kind = transceiver.receiver.track?.kind;
        transceiver.direction = "sendrecv";
        if (kind === "audio") {
          audioSenderRef.current = transceiver.sender;
          if (micTrackRef.current) await transceiver.sender.replaceTrack(micTrackRef.current);
        } else if (kind === "video") {
          videoSenderRef.current = transceiver.sender;
          if (cameraTrackRef.current) await transceiver.sender.replaceTrack(cameraTrackRef.current);
        }
      }
      await flushRemoteCandidates();
      await pc.setLocalDescription(await pc.createAnswer());
      if (session !== sessionRef.current) return;

      emitCallWaitingAccept({
        callId: waiting.callId,
        to: newPeerId,
        signalData: pc.localDescription,
      });
      release();
      setStatus("connecting");
    } catch (err) {
      if (session !== sessionRef.current) return;
      console.error("Failed to accept waiting call:", err);
      setNotice(err.message || "Could not switch to waiting call.");
    }
  }, [
    acquireMedia,
    call.waitingCall,
    closeHeldPc,
    createPeer,
    currentUser,
    dispatch,
    flushRemoteCandidates,
    remoteStream,
    syncSenders,
  ]);

  const declineWaitingCall = useCallback(() => {
    if (!call.waitingCall) return;
    emitCallWaitingDecline({ callId: call.waitingCall.callId });
    dispatch({ type: CALL_WAITING_CLEARED });
  }, [call.waitingCall, dispatch]);

  const swapHeldCall = useCallback(() => {
    if (!heldPcRef.current || !pcRef.current) return;
    // Pause outgoing on current active PC, resume on previously held PC
    syncSenders(audioSenderRef.current, videoSenderRef.current, true);
    syncSenders(heldAudioSenderRef.current, heldVideoSenderRef.current, false);

    const tmpPc = pcRef.current;
    const tmpPeer = peerIdRef.current;
    const tmpAudio = audioSenderRef.current;
    const tmpVideo = videoSenderRef.current;
    const tmpUnsub = unsubscribeRef.current;
    const tmpStream = remoteStream;

    pcRef.current = heldPcRef.current;
    peerIdRef.current = heldPeerIdRef.current;
    audioSenderRef.current = heldAudioSenderRef.current;
    videoSenderRef.current = heldVideoSenderRef.current;
    unsubscribeRef.current = heldUnsubscribeRef.current;
    setRemoteStream(heldRemoteStreamRef.current);

    heldPcRef.current = tmpPc;
    heldPeerIdRef.current = tmpPeer;
    heldAudioSenderRef.current = tmpAudio;
    heldVideoSenderRef.current = tmpVideo;
    heldUnsubscribeRef.current = tmpUnsub;
    heldRemoteStreamRef.current = tmpStream;

    emitCallSwap();
    dispatch({ type: SWAP_HELD_CALL });
  }, [dispatch, remoteStream, syncSenders]);

  const escalateToGroupCall = useCallback(
    async (inviteeIds) => {
      if (!peer?._id || !Array.isArray(inviteeIds) || inviteeIds.length === 0) return null;
      const { data } = await api.post("/meetings/escalate", {
        peerId: peer._id,
        inviteeIds,
        callType: call.callType,
      });
      dispatch(finishCall({ type: "escalated", silent: true }));
      window.location.assign(`/meet/${data.code}?autoJoin=1`);
      return data;
    },
    [call.callType, dispatch, peer?._id],
  );

  const switchMic = useCallback(
    async (deviceId) => {
      if (!navigator.mediaDevices?.getUserMedia || !deviceId) return;
      const session = sessionRef.current;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { exact: deviceId },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        const track = stream.getAudioTracks()[0];
        if (!track || session !== sessionRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        track.enabled = !mediaRef.current.muted;
        micTrackRef.current?.stop();
        micTrackRef.current = track;
        setHasMic(true);
        setSelectedDevices((prev) => ({ ...prev, audioInput: deviceId }));
        if (!call.onHold) {
          await audioSenderRef.current?.replaceTrack(track).catch(() => {});
        }
      } catch {
        setNotice("Couldn't switch microphone.");
      }
    },
    [call.onHold],
  );

  const switchCamera = useCallback(
    async (deviceId) => {
      if (!navigator.mediaDevices?.getUserMedia || !deviceId) return;
      const session = sessionRef.current;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: deviceId } },
        });
        const track = stream.getVideoTracks()[0];
        if (!track || session !== sessionRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        track.enabled = !mediaRef.current.cameraOff;
        cameraTrackRef.current?.stop();
        cameraTrackRef.current = track;

        let outgoing = track;
        if (blurEnabled) {
          blurStopRef.current?.();
          const blurred = createBlurredVideoTrack(track);
          blurStopRef.current = blurred.stop;
          blurredTrackRef.current = blurred.track;
          outgoing = blurred.track;
        }
        setSelectedDevices((prev) => ({ ...prev, videoInput: deviceId }));
        if (!call.onHold && !screenTrackRef.current && !mediaRef.current.cameraOff) {
          await sendVideo(outgoing);
        }
        refreshPreview();
      } catch {
        setNotice("Couldn't switch camera.");
      }
    },
    [blurEnabled, call.onHold, refreshPreview],
  );

  const toggleMute = useCallback(() => {
    const track = micTrackRef.current;
    if (!track) return;
    const muted = !mediaRef.current.muted;
    track.enabled = !muted;
    updateMedia({ muted });
  }, [updateMedia]);

  const sendVideo = (track) =>
    videoSenderRef.current?.replaceTrack(track).catch((e) => console.error(e));

  const toggleCamera = useCallback(async () => {
    const turningOn = mediaRef.current.cameraOff;
    if (turningOn && !cameraTrackRef.current) {
      const session = sessionRef.current;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (session !== sessionRef.current) return stream.getTracks().forEach((t) => t.stop());
        cameraTrackRef.current = stream.getVideoTracks()[0];
      } catch (err) {
        return setNotice("Couldn't access your camera.");
      }
    }
    const camera = cameraTrackRef.current;
    if (!camera) return undefined;
    camera.enabled = turningOn;
    if (!screenTrackRef.current) sendVideo(turningOn ? blurredTrackRef.current || camera : null);
    updateMedia({ cameraOff: !turningOn });
    return refreshPreview();
  }, [refreshPreview, updateMedia]);

  const toggleBackgroundBlur = useCallback(() => {
    if (blurEnabled) {
      blurStopRef.current?.();
      blurStopRef.current = null;
      blurredTrackRef.current = null;
      setBlurEnabled(false);
      if (!screenTrackRef.current && !mediaRef.current.cameraOff) {
        sendVideo(cameraTrackRef.current);
      }
      refreshPreview();
      return;
    }
    if (!cameraTrackRef.current) {
      setNotice("Turn on video to enable background blur.");
      return;
    }
    const { track, stop } = createBlurredVideoTrack(cameraTrackRef.current);
    blurStopRef.current = stop;
    blurredTrackRef.current = track;
    setBlurEnabled(true);
    if (!screenTrackRef.current && !mediaRef.current.cameraOff) {
      sendVideo(track);
    }
    refreshPreview();
  }, [blurEnabled, refreshPreview]);

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return undefined;
    }
    const id = setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  const toggleRecording = useCallback(async () => {
    if (recording && recorderRef.current) {
      const result = await recorderRef.current.stopAndDownload({ autoDownload: true });
      recorderRef.current = null;
      setRecording(false);
      if (result?.blob) {
        try {
          await uploadRecordingToVault({
            blob: result.blob,
            title: `Call with ${peer?.username || "Peer"}`,
            sourceType: "call",
            duration: result.duration || 0,
            participants: peer?._id ? [peer._id] : [],
          });
          setNotice("Recording downloaded & saved to your Vault.");
        } catch {
          setNotice("Recording downloaded locally.");
        }
      } else {
        setNotice("Recording saved.");
      }
      return;
    }
    try {
      const localAudio = micTrackRef.current ? new MediaStream([micTrackRef.current]) : null;
      const streams = [localAudio, remoteStream].filter(Boolean);
      const videoTrack =
        screenTrackRef.current ||
        remoteStream?.getVideoTracks()[0] ||
        (!mediaRef.current.cameraOff ? blurredTrackRef.current || cameraTrackRef.current : null);
      recorderRef.current = createCallRecorder({ streams, videoTrack });
      setRecording(true);
    } catch (err) {
      setNotice(err.message || "Could not start recording.");
    }
  }, [peer?._id, peer?.username, recording, remoteStream]);

  const stopScreenShare = useCallback(() => {
    const screen = screenTrackRef.current;
    if (!screen) return;
    screen.onended = null;
    screen.stop();
    screenTrackRef.current = null;
    sendVideo(!mediaRef.current.cameraOff ? blurredTrackRef.current || cameraTrackRef.current : null);
    updateMedia({ sharingScreen: false });
    refreshPreview();
  }, [refreshPreview, updateMedia]);

  const toggleScreenShare = useCallback(async () => {
    if (screenTrackRef.current) return stopScreenShare();
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return setNotice("Screen sharing isn't supported in this browser.");
    }
    const session = sessionRef.current;
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = display.getVideoTracks()[0];
      if (session !== sessionRef.current || !track) return track?.stop();
      track.onended = () => stopScreenShare(); // browser's own "Stop sharing"
      screenTrackRef.current = track;
      await sendVideo(track);
      updateMedia({ sharingScreen: true });
      return refreshPreview();
    } catch (err) {
      if (err?.name !== "NotAllowedError") setNotice("Couldn't start screen sharing.");
      return undefined;
    }
  }, [refreshPreview, stopScreenShare, updateMedia]);

  const getPeerConnections = useCallback(() => [pcRef.current].filter(Boolean), []);

  return {
    getPeerConnections,
    call,
    active,
    peer,
    currentUser,
    status,
    duration,
    notice,
    media,
    hasMic,
    blurEnabled,
    recording,
    recordingSeconds,
    localStream,
    remoteStream,
    accept,
    hangUp,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    toggleBackgroundBlur,
    toggleRecording,
    toggleHold,
    acceptWaitingCall,
    declineWaitingCall,
    swapHeldCall,
    escalateToGroupCall,
    selectedDevices,
    switchMic,
    switchCamera,
  };
}
