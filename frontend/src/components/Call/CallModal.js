import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  Box,
  Modal,
  Typography,
  IconButton,
  CircularProgress,
  Button,
  Avatar,
} from "@mui/material";
import {
  CallEnd,
  MicOff,
  Mic,
  VideocamOff,
  Close,
  Call,
  ScreenShare,
  StopScreenShare,
} from "@mui/icons-material";
import VideocamIcon from "@mui/icons-material/Videocam";

import {
  clearCallStateAction,
  setLocalStreamAction,
  setRemoteStreamAction,
  setCallErrorAction,
} from "../../redux/actions/callActions";

import {
  emitAnswerCall,
  emitCallUser,
  emitEndCall,
  emitIceCandidate,
  getSocket,
  processQueuedIceCandidates,
} from "../../services/socketService";

import caller_ringing from "../../assets/sounds/caller_ringing.mp3";
import incoming_ringing from "../../assets/sounds/incoming_ringing.mp3";
import call_ended from "../../assets/sounds/call_ended.mp3";

const iceConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    // Add TURN servers for cross-network calls
    // Replace with your own TURN server credentials
    // Example free TURN services: Twilio, Metered.ca, Xirsys
    // { urls: "turn:your-turn-server.com:3478", username: "user", credential: "password" },
    // {
    //   urls: "turn:global.relay.metered.ca:80",
    //   username: "anonymous",
    //   credential: "anonymous",
    // },
  ],
};

let peerConnection = null;
let localStream = null;
let localAudioTransceiver = null;
let localVideoTransceiver = null;

let isNegotiating = false;

const CallModal = () => {
  const dispatch = useDispatch();
  const {
    isCallInProgress,
    isReceivingCall,
    isMakingCall,
    caller,
    callee,
    peerSignal,
    remoteStream,
    callError,
    callType,
  } = useSelector((state) => state.call);
  const { user: currentUser } = useSelector((state) => state.auth);

  const localVideoRef = useRef();
  const remoteVideoRef = useRef();
  const callerRingingAudioRef = useRef(null);
  const incomingRingingAudioRef = useRef(null);
  const callEndedAudioRef = useRef(null);

  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(true);
  const [callStatus, setCallStatus] = useState("Connecting...");
  const [hasVideoCapability, setHasVideoCapability] = useState(false);
  const [hasAudioCapability, setHasAudioCapability] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  const [isRingingCaller, setIsRingingCaller] = useState(false);
  const [isRingingRecipient, setIsRingingRecipient] = useState(false);

  const [initialOfferSent, setInitialOfferSent] = useState(false);
  const previousVideoTrackRef = useRef(null);
  const screenTrackRef = useRef(null);

  const [callDuration, setCallDuration] = useState(0);
  const [connectionQuality, setConnectionQuality] = useState("checking");

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const isModalOpen =
    isCallInProgress || isReceivingCall || isMakingCall || !!callError;

  const peerUser = useMemo(() => {
    if (isReceivingCall) return caller;
    if (isMakingCall || isCallInProgress) return callee;
    return null;
  }, [isReceivingCall, isMakingCall, isCallInProgress, caller, callee]);

  const getMedia = useCallback(
    async (requestAudio = true, requestVideo = false) => {
      try {
        if (!navigator.mediaDevices) {
          const errorMessage =
            "Media devices API not available in this browser/context (requires HTTPS or localhost).";
          console.error(errorMessage);

          dispatch(
            setCallErrorAction({
              message: errorMessage,
              type: "api_not_available",
            }),
          );
          return null;
        }

        console.log(
          `Attempting to get media stream (audio: ${requestAudio}, video: ${requestVideo})...`,
        );
        const stream = await navigator.mediaDevices.getUserMedia({
          video: requestVideo ? { facingMode: "user" } : false,
          audio: requestAudio,
        });
        console.log("Media stream obtained successfully.", stream);
        return stream;
      } catch (err) {
        console.error("Error accessing media devices:", err);
        let errorMessage = "Failed to access media devices.";
        let errorType = "unknown_media_error";

        if (err.name === "NotFoundError") {
          errorMessage = requestVideo
            ? "No camera detected."
            : "No microphone detected.";
          errorType = "not_found";
          if (requestVideo) setHasVideoCapability(false);

          if (requestAudio) setHasAudioCapability(false);
        } else if (
          err.name === "NotAllowedError" ||
          err.name === "PermissionDeniedError"
        ) {
          errorMessage =
            "Permission denied to access media devices. Please allow access in browser settings.";
          errorType = "permission_denied";
          if (requestVideo) setHasVideoCapability(false);
          if (requestAudio) setHasAudioCapability(false);
        } else if (err.name === "NotReadableError") {
          errorMessage =
            "Media device is currently in use by another application.";
          errorType = "device_busy";
          if (requestVideo) setHasVideoCapability(false);
          if (requestAudio) setHasAudioCapability(false);
        } else if (err.name === "OverconstrainedError") {
          errorMessage =
            "Media constraints could not be satisfied (e.g., requested resolution/frame rate not supported).";
          errorType = "overconstrained";
          if (requestVideo) setHasVideoCapability(false);
          if (requestAudio) setHasAudioCapability(false);
        } else if (err.name === "SecurityError") {
          errorMessage =
            "Media access blocked due to a security error (e.g., using http instead of https).";
          errorType = "security_error";
          if (requestVideo) setHasVideoCapability(false);
          if (requestAudio) setHasAudioCapability(false);
        } else if (err.name === "TypeError") {
          errorMessage = "Invalid media constraints specified.";
          errorType = "type_error";
          if (requestVideo) setHasVideoCapability(false);
          if (requestAudio) setHasAudioCapability(false);
        } else if (err.name === "AbortError") {
          errorMessage = "Media access aborted (e.g., device unplugged).";
          errorType = "abort_error";
          if (requestVideo) setHasVideoCapability(false);
          if (requestAudio) setHasAudioCapability(false);
        }

        dispatch(
          setCallErrorAction({
            message: errorMessage,
            type: errorType,
            detail: err.message,
          }),
        );
        return null;
      }
    },
    [dispatch, setHasAudioCapability, setHasVideoCapability],
  );

  const emitSignal = useCallback((data) => {
    try {
      const socket = getSocket();

      if (socket && socket.connected && data.to && data.from && data.signalData) {
        console.log(
          "[SocketService] Emitting 'signal':",
          data.signalData.type || "candidate",
        );
        socket.emit("signal", data);
      } else {
        console.error(
          "[SocketService] Cannot emit 'signal': socket not connected or missing data.",
          data,
        );
      }
    } catch (e) {
      console.warn("Socket not initialized:", e.message);
    }
  }, []);

  const handleEndCall = useCallback(
    (emitSignalToPeer = true) => {
      console.log("Ending call...", { emitSignalToPeer, peerUser });

      setIsRingingCaller(false);
      setIsRingingRecipient(false);
      if (callEndedAudioRef.current) {
        callEndedAudioRef.current
          .play()
          .catch((e) => console.warn("Failed to play call ended sound:", e));
      }

      if (emitSignalToPeer && peerUser) {
        console.log(`Emitting 'endCall' signal to peer ${peerUser._id}.`);

        emitEndCall({
          to: peerUser._id,
          from: { _id: currentUser._id, username: currentUser.username },
        });
      } else {
        console.log("Not emitting endCall signal.");
      }

      if (localStream) {
        console.log("Stopping local stream tracks during handleEndCall.");
        localStream.getTracks().forEach((track) => {
          console.log(`Stopping track: ${track.kind}: ${track.id}`);
          try {
            track.stop();
          } catch (e) {
            console.warn("Error stopping track on endCall:", e);
          }
        });
      }
      localStream = null;

      if (peerConnection) {
        console.log("Closing peer connection during handleEndCall.");
        try {
          peerConnection.close();
        } catch (e) {
          console.warn("Error closing PC on endCall:", e);
        }
      }

      peerConnection = null;
      localAudioTransceiver = null;
      localVideoTransceiver = null;
      isNegotiating = false;

      if (typeof window !== "undefined" && window.queuedIceCandidates) {
        console.log("Clearing queued ICE candidates during call end.");
        window.queuedIceCandidates = [];
      }

      dispatch(clearCallStateAction());
    },
    [peerUser, currentUser, dispatch, emitEndCall, localStream, peerConnection],
  );

  const setupPeerConnection = useCallback(() => {
    if (peerConnection) {
      console.log(
        "Closing existing peer connection before setting up a new one.",
      );
      peerConnection.close();

      peerConnection = null;
      localAudioTransceiver = null;
      localVideoTransceiver = null;
      isNegotiating = false;
    }
    console.log("Creating new RTCPeerConnection with transceivers.");
    peerConnection = new RTCPeerConnection(iceConfiguration);

    localAudioTransceiver = peerConnection.addTransceiver("audio", {
      direction: "sendrecv",
    });
    console.log("Added audio transceiver.");

    localVideoTransceiver = peerConnection.addTransceiver("video", {
      direction: "inactive",
    });
    console.log("Added video transceiver (inactive initially).");

    peerConnection.onicecandidate = (event) => {
      if (
        event.candidate &&
        peerUser?._id &&
        peerConnection &&
        peerConnection.signalingState !== "closed" &&
        peerConnection.iceConnectionState !== "closed" &&
        peerConnection.iceConnectionState !== "disconnected"
      ) {
        console.log("Generated ICE candidate, emitting.");
        emitIceCandidate({
          candidate: event.candidate,
          to: peerUser._id,
          from: { _id: currentUser._id },
        });
      } else {
        console.log(
          `ICE candidate generated but not sent. Candidate: ${!!event.candidate}, Peer: ${!!peerUser?._id}, PC State: ${
            peerConnection?.signalingState
          }/${peerConnection?.iceConnectionState}`,
        );
      }
    };

    peerConnection.ontrack = (event) => {
      console.log("Received remote track:", event.track.kind, event.streams);

      if (
        !peerConnection ||
        peerConnection?.signalingState === "closed" ||
        peerConnection?.iceConnectionState === "closed" ||
        peerConnection?.iceConnectionState === "disconnected"
      ) {
        console.warn("Received remote track but PC is closed, ignoring.");
        return;
      }

      if (event.track.kind === "video" && remoteVideoRef.current) {
        console.log(
          "Received remote video track. Setting remote video source.",
        );

        if (event.streams && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
          dispatch(setRemoteStreamAction(event.streams[0]));
        } else {
          console.warn(
            "Received video track, but event.streams is empty. Cannot set srcObject reliably.",
          );

          const newStream = new MediaStream([event.track]);
          remoteVideoRef.current.srcObject = newStream;
          dispatch(setRemoteStreamAction(newStream));
        }
      } else if (event.track.kind === "audio") {
        console.log("Received remote audio track.");
      }
    };

    peerConnection.oniceconnectionstatechange = () => {
      const state = peerConnection?.iceConnectionState;
      console.log("ICE connection state change:", state);
      if (!peerConnection) {
        console.warn("ICE state change fired but peerConnection is null.");
        return;
      }
      switch (state) {
        case "checking":
          setCallStatus("Connecting...");
          setConnectionQuality("checking");
          break;
        case "connected":
        case "completed":
          setCallStatus("Connected");
          setConnectionQuality("good");
          console.log("ICE Connection successful! Call is established.");
          dispatch({ type: "CALL_CONNECTION_SUCCESS" });
          setIsRingingCaller(false);
          setIsRingingRecipient(false);

          if (peerConnection?.remoteDescription) {
            processQueuedIceCandidates(peerConnection);
          }
          break;
        case "failed":
          setCallStatus("Connection failed.");
          setConnectionQuality("bad");
          console.error("ICE connection failed.");
          dispatch(
            setCallErrorAction({
              message: "Connection failed.",
              type: "ice_failed",
              detail: `ICE State: ${state}`,
            }),
          );
          handleEndCall(false);
          break;
        case "disconnected":
          setCallStatus("Disconnected");
          setConnectionQuality("bad");
          console.warn("ICE disconnected.");

          dispatch(
            setCallErrorAction({
              message: "Call disconnected.",
              type: "ice_disconnected",
              detail: `ICE State: ${state}`,
            }),
          );
          handleEndCall(false);
          break;
        case "closed":
          setCallStatus("Call Ended");
          setConnectionQuality("disconnected");
          console.log("ICE connection closed.");

          break;
        default:
          break;
      }
    };

    peerConnection.onnegotiationneeded = async () => {
      console.log(
        `Negotiation needed. Signaling state: ${peerConnection.signalingState}, ICE state: ${peerConnection.iceConnectionState}, isNegotiating: ${isNegotiating}`,
      );

      if (
        !peerConnection ||
        peerConnection.signalingState === "closed" ||
        peerConnection.iceConnectionState === "closed" ||
        peerConnection.iceConnectionState === "disconnected"
      ) {
        console.log(
          `Negotiation needed ignored. PC state: ${peerConnection?.signalingState}/${peerConnection?.iceConnectionState}`,
        );
        return;
      }

      if (isNegotiating || peerConnection.signalingState !== "stable") {
        console.log(
          `Negotiation needed ignored. Already negotiating or not stable. State: ${peerConnection.signalingState}, isNegotiating: ${isNegotiating}`,
        );
        return;
      }

      isNegotiating = true;

      console.log("Negotiation needed: Creating OFFER...");
      try {
        const offer = await peerConnection.createOffer();

        if (
          !peerConnection ||
          peerConnection.signalingState === "closed" ||
          peerConnection.iceConnectionstate === "closed" ||
          peerConnection.iceConnectionState === "disconnected"
        ) {
          console.warn(
            "Peer connection closed after createOffer during renegotiation.",
          );

          return;
        }

        await peerConnection.setLocalDescription(offer);
        console.log("Local description (offer) set for renegotiation.");

        emitSignal({
          signalData: peerConnection.localDescription,
          to: peerUser._id,
          from: {
            _id: currentUser._id,
            username: currentUser.username,
            avatar: currentUser.avatar,
          },
        });
        console.log("Emitted signal (offer) for renegotiation.");
      } catch (error) {
        console.error(
          "Error creating or sending offer during renegotiation:",
          error,
        );
        if (error instanceof DOMException) {
          console.error(
            `DOMException Name: ${error.name}, Message: ${error.message}`,
          );
        }

        dispatch(
          setCallErrorAction({
            message: "Renegotiation failed.",
            type: "negotiation_error",
            detail: error.message,
          }),
        );
      } finally {
        isNegotiating = false;
      }
    };

    if (typeof window !== "undefined") {
      window.currentPeerConnection = peerConnection;
      console.log(
        `Global PC reference set to: ${peerConnection ? "exists" : "null"}`,
      );
    }

    return peerConnection;
  }, [
    dispatch,
    setRemoteStreamAction,
    setCallStatus,
    setCallErrorAction,
    handleEndCall,
    emitSignal,
    peerUser,
    currentUser,
    processQueuedIceCandidates,
  ]);

  const handleToggleMute = useCallback(() => {
    const audioTrack = localAudioTransceiver?.sender?.track;

    if (audioTrack) {
      const newState = !isMuted;
      audioTrack.enabled = newState;
      setIsMuted(newState);
      console.log(`Microphone ${newState ? "muted" : "unmuted"}`);
    } else {
      console.warn("No audio track found to toggle mute.");
    }
  }, [isMuted, setIsMuted, localAudioTransceiver]);

  const handleToggleVideo = useCallback(async () => {
    if (isScreenSharing) {
      return;
    }

    if (
      !peerConnection ||
      !localVideoTransceiver ||
      peerConnection.signalingState === "closed" ||
      peerConnection.iceConnectionState === "closed" ||
      peerConnection.iceConnectionState === "disconnected"
    ) {
      console.warn(
        "Peer connection or video transceiver not ready/valid, cannot toggle video.",
      );
      return;
    }

    if (!hasVideoCapability) {
      console.warn("User does not have video capability.");
      setIsCameraOff(true);
      return;
    }

    const videoTrack = localVideoTransceiver.sender?.track;
    const tryingToTurnOn = isCameraOff;

    if (tryingToTurnOn) {
      console.log("Attempting to turn video ON...");

      if (videoTrack && !videoTrack.stopped) {
        console.log("Existing video track found. Enabling it.");
        videoTrack.enabled = true;

        localVideoTransceiver.direction = "sendrecv";

        setIsCameraOff(false);
        console.log("Existing video track enabled. Video ON.");
      } else {
        console.log(
          "No video track found. Attempting to get new video stream...",
        );
        try {
          const newVideoStream = await getMedia(false, true);

          if (
            !peerConnection ||
            !localVideoTransceiver ||
            peerConnection.signalingState === "closed" ||
            peerConnection.iceConnectionstate === "closed" ||
            peerConnection.iceConnectionState === "disconnected"
          ) {
            console.warn(
              "Peer connection closed after getting new video stream. Cannot add track.",
            );
            if (newVideoStream)
              newVideoStream.getTracks().forEach((track) => track.stop());
            return;
          }

          if (newVideoStream && newVideoStream.getVideoTracks().length > 0) {
            const newVideoTrack = newVideoStream.getVideoTracks()[0];
            console.log("Obtained new video track:", newVideoTrack);

            if (!localStream) {
              console.warn(
                "localStream is null when adding video track. Creating new MediaStream.",
              );
              localStream = new MediaStream();
              dispatch(setLocalStreamAction(localStream));
            }
            localStream.getVideoTracks().forEach((track) => {
              try {
                track.stop();
              } catch (e) {}
            });
            localStream.addTrack(newVideoTrack);

            if (localVideoRef.current) {
              localVideoRef.current.srcObject = localStream;
            }

            localVideoTransceiver.sender
              .replaceTrack(newVideoTrack)
              .then(() => {
                console.log("Video track successfully replaced on sender.");

                localVideoTransceiver.direction = "sendrecv";

                setIsCameraOff(false);
                console.log("New video track set on sender. Video ON.");
              })
              .catch((error) => {
                console.error("Error replacing video track on sender:", error);
              });
          } else {
            console.warn(
              "getMedia(false, true) succeeded but returned no video tracks.",
            );
          }
        } catch (err) {
          console.error("Error getting video stream for toggle:", err);
        }
      }
    } else {
      console.log("Attempting to turn video OFF...");

      if (videoTrack && !videoTrack.stopped) {
        videoTrack.enabled = false;
        console.log(`Video track ${videoTrack.id} disabled.`);

        localVideoTransceiver.direction = "sendonly";

        setIsCameraOff(true);
        console.log("Video successfully turned OFF.");
      } else {
        console.warn(
          "Cannot turn video OFF: No video track found or stopped, but state was ON?",
        );

        if (localVideoTransceiver) localVideoTransceiver.direction = "inactive";
        setIsCameraOff(true);
      }
    }
  }, [
    localStream,
    peerConnection,
    hasVideoCapability,
    isCameraOff,
    isScreenSharing,
    setIsCameraOff,
    getMedia,
    dispatch,
    setLocalStreamAction,
    localVideoRef,
    localVideoTransceiver,
  ]);

  const stopScreenShare = useCallback(async () => {
    if (!localVideoTransceiver) {
      setIsScreenSharing(false);
      return;
    }

    const screenTrack = screenTrackRef.current;
    if (screenTrack) {
      screenTrack.onended = null;
      try {
        screenTrack.stop();
      } catch (error) {
        console.warn("Error stopping screen track:", error);
      }
    }

    screenTrackRef.current = null;

    const previousTrack = previousVideoTrackRef.current;
    if (previousTrack && previousTrack.readyState === "live") {
      await localVideoTransceiver.sender.replaceTrack(previousTrack);

      if (!localStream) {
        localStream = new MediaStream();
        dispatch(setLocalStreamAction(localStream));
      }

      localStream.getVideoTracks().forEach((track) => {
        if (track !== previousTrack) {
          localStream.removeTrack(track);
        }
      });

      if (!localStream.getVideoTracks().includes(previousTrack)) {
        localStream.addTrack(previousTrack);
      }

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStream;
      }
      setIsCameraOff(!previousTrack.enabled);
    } else {
      await localVideoTransceiver.sender.replaceTrack(null);
      if (localStream) {
        localStream
          .getVideoTracks()
          .forEach((track) => localStream.removeTrack(track));
      }
      if (localVideoRef.current && localStream) {
        localVideoRef.current.srcObject = localStream;
      }
      setIsCameraOff(true);
    }

    previousVideoTrackRef.current = null;
    setIsScreenSharing(false);
  }, [dispatch]);

  const handleToggleScreenShare = useCallback(async () => {
    if (
      !peerConnection ||
      !localVideoTransceiver ||
      peerConnection.signalingState === "closed" ||
      peerConnection.iceConnectionState === "closed" ||
      peerConnection.iceConnectionState === "disconnected"
    ) {
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      return;
    }

    if (isScreenSharing) {
      try {
        await stopScreenShare();
      } catch (error) {
        console.error("Failed to stop screen sharing:", error);
      }
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const displayTrack = displayStream.getVideoTracks()[0];

      if (!displayTrack) {
        return;
      }

      previousVideoTrackRef.current =
        localVideoTransceiver.sender?.track || null;
      screenTrackRef.current = displayTrack;

      displayTrack.onended = () => {
        stopScreenShare().catch((error) => {
          console.error(
            "Failed to restore media after screen share ended:",
            error,
          );
        });
      };

      await localVideoTransceiver.sender.replaceTrack(displayTrack);
      localVideoTransceiver.direction = "sendrecv";

      if (!localStream) {
        localStream = new MediaStream();
        dispatch(setLocalStreamAction(localStream));
      }

      localStream.getVideoTracks().forEach((track) => {
        if (track !== previousVideoTrackRef.current) {
          localStream.removeTrack(track);
        }
      });

      localStream.addTrack(displayTrack);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = new MediaStream([displayTrack]);
      }

      setIsScreenSharing(true);
      setIsCameraOff(false);
    } catch (error) {
      if (error?.name !== "NotAllowedError") {
        console.error("Error starting screen share:", error);
      }
    }
  }, [dispatch, isScreenSharing, stopScreenShare]);

  const handleAcceptCall = useCallback(async () => {
    if (
      !isReceivingCall ||
      !peerSignal ||
      typeof peerSignal !== "object" ||
      peerSignal.type !== "offer" ||
      !peerUser ||
      !currentUser
    ) {
      console.warn(
        "handleAcceptCall called in incorrect state or with invalid signal.",
      );

      dispatch(
        setCallErrorAction({
          message: "Invalid call state or signal for accept.",
          type: "accept_invalid_state",
        }),
      );
      handleEndCall(false);
      return;
    }
    setIsRingingRecipient(false);
    setCallStatus("Connecting...");
    dispatch({ type: "MY_CALL_ACCEPTED" });

    setupPeerConnection();

    const wantsVideo = callType === "video";
    const stream = await getMedia(true, wantsVideo);

    if (!stream) {
      console.error("Failed to get media stream when accepting call.");

      if (callError?.type !== "api_not_available") {
        dispatch(
          setCallErrorAction({
            message: "Microphone required to accept call.",
            type: "mic_required",
          }),
        );
      }
      return;
    }
    localStream = stream;
    dispatch(setLocalStreamAction(stream));

    const audioTrack = stream.getAudioTracks()[0];
    const videoTrack = stream.getVideoTracks()[0];

    if (audioTrack && localAudioTransceiver) {
      localAudioTransceiver.sender
        .replaceTrack(audioTrack)
        .then(() =>
          console.log("Audio track successfully added to sender on accept."),
        )
        .catch((e) =>
          console.error("Error setting audio track on sender on accept:", e),
        );

      audioTrack.enabled = !isMuted;
    } else {
      console.warn(
        "No audio track obtained or no audio transceiver when accepting call.",
      );
      dispatch(
        setCallErrorAction({
          message: "Microphone required to accept call.",
          type: "mic_required",
        }),
      );

      return;
    }

    if (videoTrack && localVideoTransceiver) {
      localVideoTransceiver.direction = "sendrecv";
      localVideoTransceiver.sender
        .replaceTrack(videoTrack)
        .then(() => {
          setIsCameraOff(false);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        })
        .catch((e) =>
          console.error("Error setting video track on sender on accept:", e),
        );
    } else {
      setIsCameraOff(true);
    }

    if (peerConnection) {
      try {
        console.log("Setting remote description (OFFER) when accepting.");

        await peerConnection.setRemoteDescription(
          new RTCSessionDescription(peerSignal),
        );
        console.log(
          "Remote description (offer) set successfully when accepting.",
        );

        console.log("Creating ANSWER...");

        const answer = await peerConnection.createAnswer();

        if (
          !peerConnection ||
          peerConnection.signalingState === "closed" ||
          peerConnection.iceConnectionstate === "closed" ||
          peerConnection.iceConnectionState === "disconnected"
        ) {
          console.warn("Peer connection closed after createAnswer on accept.");
          return;
        }

        await peerConnection.setLocalDescription(answer);
        console.log(
          "Local description (answer) set successfully when accepting.",
        );

        emitAnswerCall({
          signalData: peerConnection.localDescription,
          to: peerUser._id,
          from: {
            _id: currentUser._id,
            username: currentUser.username,
            avatar: currentUser.avatar,
          },
        });
        console.log("Emitted answerCall event with ANSWER.");

        processQueuedIceCandidates(peerConnection);
      } catch (error) {
        console.error("Error accepting call:", error);
        if (error instanceof DOMException) {
          console.error(
            `DOMException Name: ${error.name}, Message: ${error.message}`,
          );
        }
        dispatch(
          setCallErrorAction({
            message: "Failed to accept call.",
            type: "accept_error",
            detail: error.message,
          }),
        );
        handleEndCall(true);
      }
    } else {
      console.error("Peer connection is null when accepting call.");
      dispatch(
        setCallErrorAction({
          message: "Failed to setup connection on accept (PC null).",
          type: "pc_setup_accept_error",
        }),
      );
      handleEndCall(true);
    }
  }, [
    isReceivingCall,
    peerSignal,
    peerUser,
    currentUser,
    dispatch,
    getMedia,
    setupPeerConnection,
    emitAnswerCall,
    processQueuedIceCandidates,
    handleEndCall,
    setIsRingingRecipient,
    setLocalStreamAction,
    isMuted,
    localAudioTransceiver,
    peerConnection,
    callError,
    callType,
  ]);

  const handleRejectCall = useCallback(() => {
    if (isReceivingCall && peerUser && currentUser) {
      console.log("Rejecting incoming call.");
      setIsRingingRecipient(false);

      emitEndCall({
        to: peerUser._id,
        from: { _id: currentUser._id, username: currentUser.username },
      });
      dispatch(clearCallStateAction());
    } else {
      console.warn("Reject called in incorrect state.");
    }
  }, [
    isReceivingCall,
    peerUser,
    currentUser,
    dispatch,
    clearCallStateAction,
    emitEndCall,
    setIsRingingRecipient,
  ]);

  useEffect(() => {
    if (isMakingCall && peerUser && currentUser && !initialOfferSent) {
      console.log("Initiating call setup for CALLER...");
      setCallStatus("Ringing...");
      setInitialOfferSent(true);
      setIsRingingCaller(true);

      setupPeerConnection();

      getMedia(true, callType === "video").then(async (stream) => {
        if (stream && peerConnection && localAudioTransceiver) {
          console.log("Initial audio-only stream obtained.");
          localStream = stream;
          dispatch(setLocalStreamAction(stream));

          const audioTrack = stream.getAudioTracks()[0];
          const videoTrack = stream.getVideoTracks()[0];

          if (audioTrack) {
            localAudioTransceiver.sender
              .replaceTrack(audioTrack)
              .then(() => {
                console.log("Audio track successfully added to sender.");

                audioTrack.enabled = !isMuted;

                if (
                  peerConnection &&
                  peerConnection.signalingState === "stable" &&
                  !isNegotiating
                ) {
                  isNegotiating = true;
                  console.log(
                    "Explicitly creating initial OFFER after adding audio track...",
                  );
                  peerConnection
                    .createOffer()
                    .then((offer) => peerConnection.setLocalDescription(offer))
                    .then(() => {
                      console.log(
                        "Explicitly created and set initial OFFER after adding track.",
                      );

                      emitCallUser({
                        signalData: peerConnection.localDescription,
                        userToCallId: peerUser._id,
                        from: {
                          _id: currentUser._id,
                          username: currentUser.username,
                          avatar: currentUser.avatar,
                        },
                      });
                      console.log(
                        "Emitted explicit initial callUser event with OFFER.",
                      );
                    })
                    .catch((error) => {
                      console.error(
                        "Error creating/setting explicit initial offer:",
                        error,
                      );
                      dispatch(
                        setCallErrorAction({
                          message:
                            "Failed to start call (explicit offer failed).",
                          type: "explicit_offer_error",
                          detail: error.message,
                        }),
                      );
                      handleEndCall(true);
                    })
                    .finally(() => {
                      isNegotiating = false;
                    });

                  if (videoTrack && localVideoTransceiver) {
                    localVideoTransceiver.direction = "sendrecv";
                    localVideoTransceiver.sender
                      .replaceTrack(videoTrack)
                      .then(() => {
                        setIsCameraOff(false);
                        if (localVideoRef.current) {
                          localVideoRef.current.srcObject = stream;
                        }
                      })
                      .catch((e) =>
                        console.error(
                          "Error setting initial video track on sender:",
                          e,
                        ),
                      );
                  } else {
                    setIsCameraOff(true);
                  }
                } else {
                  console.warn(
                    `PC state (${peerConnection?.signalingState}) not stable or already negotiating (${isNegotiating}) after adding audio track. Relying on onnegotiationneeded.`,
                  );
                }
              })
              .catch((e) =>
                console.error("Error setting audio track on sender:", e),
              );
          } else {
            console.warn("No audio track obtained when making call.");

            dispatch(
              setCallErrorAction({
                message: "Microphone required to start call.",
                type: "mic_required",
              }),
            );
            handleEndCall(true);
          }
        } else if (!stream) {
          console.error("Failed to get initial audio stream.");
          handleEndCall(true);
        } else {
          console.error(
            "Peer connection or audio transceiver null after getting stream.",
          );
          dispatch(
            setCallErrorAction({
              message: "Failed to setup call after getting media.",
              type: "setup_after_media_error",
            }),
          );
          handleEndCall(true);
        }
      });
    }

    return () => {
      if (!isMakingCall && initialOfferSent) {
        console.log("Cleanup: Resetting initialOfferSent state.");
        setInitialOfferSent(false);
      }
    };
  }, [
    isMakingCall,
    peerUser?._id,
    currentUser?._id,
    dispatch,
    initialOfferSent,
    getMedia,
    setupPeerConnection,
    handleEndCall,
    setIsRingingCaller,
    setLocalStreamAction,
    isMuted,
    callType,
    localAudioTransceiver,
    peerConnection,
    emitCallUser,
  ]);

  useEffect(() => {
    if (
      !isCallInProgress &&
      !isMakingCall &&
      !isReceivingCall &&
      isScreenSharing
    ) {
      stopScreenShare().catch((error) => {
        console.error("Failed to clean up screen share after call end:", error);
      });
    }
  }, [
    isCallInProgress,
    isMakingCall,
    isReceivingCall,
    isScreenSharing,
    stopScreenShare,
  ]);

  useEffect(() => {
    let interval;
    if (isCallInProgress) {
      interval = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else if (!isCallInProgress && callDuration > 0) {
      setCallDuration(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isCallInProgress, callDuration]);

  useEffect(() => {
    if (
      isReceivingCall &&
      !callError &&
      peerUser &&
      currentUser &&
      peerSignal &&
      peerSignal.type === "offer"
    ) {
      console.log(
        "Received incoming call signal (initial offer). Starting recipient ringing.",
      );

      setCallStatus(`Incoming call from ${peerUser?.username || "Unknown"}...`);

      setIsRingingRecipient(true);
    } else if (isReceivingCall && peerSignal && peerSignal.type !== "offer") {
      console.warn(
        `Received signal type ${peerSignal.type} while in isReceivingCall state. Ignoring.`,
      );
    } else if (!isReceivingCall && isRingingRecipient) {
      console.log(
        "Incoming call state ended unexpectedly or handled. Stopping recipient ringing.",
      );
      setIsRingingRecipient(false);
    }
  }, [
    isReceivingCall,
    peerUser,
    currentUser,
    peerSignal,
    callError,

    setIsRingingRecipient,
    setCallStatus,
  ]);

  useEffect(() => {
    const pc = peerConnection;

    if (
      !isReceivingCall &&
      isModalOpen &&
      !callError &&
      peerSignal &&
      typeof peerSignal === "object" &&
      pc &&
      pc.signalingState !== "closed" &&
      pc.iceConnectionState !== "closed" &&
      pc.iceConnectionState !== "disconnected"
    ) {
      if (peerSignal.candidate) {
        console.log("Received ICE candidate. Attempting to add.");

        if (pc.remoteDescription) {
          pc.addIceCandidate(new RTCIceCandidate(peerSignal.candidate)).catch(
            (e) => console.error("Error adding received ICE candidate", e),
          );
        } else {
          console.log("Remote description not set, queueing ICE candidate.");
          processQueuedIceCandidates(peerSignal.candidate);
        }

        return;
      }

      console.log(`Processing received SDP signal (${peerSignal.type})...`);
      try {
        const signalSDP = new RTCSessionDescription(peerSignal);

        if (isNegotiating) {
          console.warn(
            `Ignoring received SDP signal (${signalSDP.type}) while isNegotiating flag is true.`,
          );

          return;
        }

        isNegotiating = true;

        if (pc.signalingState === "stable") {
          if (signalSDP.type === "offer") {
            console.log(
              "Received OFFER while stable (renegotiation). Setting remote description.",
            );

            if (pc.signalingState === "stable") {
              pc.setRemoteDescription(signalSDP)
                .then(async () => {
                  console.log(
                    "Remote description (offer) set successfully (renegotiation).",
                  );

                  if (pc.signalingState === "have-remote-offer") {
                    console.log("Creating ANSWER for renegotiation...");
                    const answer = await pc.createAnswer();
                    if (
                      !peerConnection ||
                      peerConnection.signalingState === "closed" ||
                      peerConnection.iceConnectionstate === "closed" ||
                      peerConnection.iceConnectionState === "disconnected"
                    ) {
                      console.warn(
                        "PC closed after createAnswer for renegotiation.",
                      );
                      return;
                    }
                    await peerConnection.setLocalDescription(answer);
                    console.log(
                      "Created and set local description (answer) for renegotiation.",
                    );
                    emitSignal({
                      signalData: pc.localDescription,
                      to: peerUser._id,
                      from: {
                        _id: currentUser._id,
                        username: currentUser.username,
                        avatar: currentUser.avatar,
                      },
                    });
                    console.log("Emitted signal (answer) for renegotiation.");
                    processQueuedIceCandidates(pc);
                  } else {
                    console.warn(
                      `PC not in have-remote-offer state (${pc.signalingState}) after setting remote offer. Not creating answer.`,
                    );
                  }
                })
                .catch((error) => {
                  console.error("Error processing renegotiation offer:", error);
                  if (error instanceof DOMException)
                    console.error(
                      `DOMException Name: ${error.name}, Message: ${error.message}`,
                    );
                  dispatch(
                    setCallErrorAction({
                      message: "Failed to process renegotiation offer.",
                      type: "renegotiation_offer_error",
                      detail: error.message,
                    }),
                  );
                })
                .finally(() => {
                  isNegotiating = false;
                });
            } else {
              console.warn(
                "Ignoring received renegotiation OFFER because PC is not stable.",
              );
              isNegotiating = false;
            }
          } else {
            console.warn(
              `Received unexpected SDP signal type (${signalSDP.type}) while in stable state. Ignoring.`,
            );
            isNegotiating = false;
          }
        } else if (pc.signalingState === "have-local-offer") {
          if (signalSDP.type === "answer") {
            console.log("Received ANSWER. Setting remote description.");

            if (pc.signalingState === "have-local-offer") {
              pc.setRemoteDescription(signalSDP)
                .then(() => {
                  console.log("Remote description (answer) set successfully.");
                  processQueuedIceCandidates(pc);
                })
                .catch((error) => {
                  console.error(
                    "Error setting remote description with answer:",
                    error,
                  );
                  if (error instanceof DOMException)
                    console.error(
                      `DOMException Name: ${error.name}, Message: ${error.message}`,
                    );
                  dispatch(
                    setCallErrorAction({
                      message: "Failed to process answer signal.",
                      type: "set_remote_description_error",
                      detail: error.message,
                    }),
                  );
                  handleEndCall(true);
                })
                .finally(() => {
                  isNegotiating = false;
                });
            } else {
              console.warn(
                "Ignoring received ANSWER while not in have-local-offer state.",
              );
              isNegotiating = false;
            }
          } else {
            console.warn(
              `Received unexpected SDP signal type (${signalSDP.type}) while in have-local-offer state. Ignoring.`,
            );
            isNegotiating = false;
          }
        } else {
          console.log(
            `Received signal (${signalSDP.type}) in signalingState: ${pc.signalingState}. Attempting fallback set remote description.`,
          );

          if (
            pc.signalingState !== "closed" &&
            pc.iceConnectionState !== "closed" &&
            pc.iceConnectionState !== "disconnected"
          ) {
            pc.setRemoteDescription(signalSDP)
              .then(() => {
                console.log(
                  "Remote description set successfully in other state.",
                );

                if (
                  pc.signalingState === "have-remote-offer" &&
                  !isReceivingCall
                ) {
                  console.log(
                    "Setting remote description made PC have-remote-offer. Creating ANSWER...",
                  );
                  return pc.createAnswer();
                } else {
                  return Promise.resolve();
                }
              })
              .then((answer) => {
                if (answer) {
                  console.log(
                    "Setting local description (answer) in fallback handler...",
                  );
                  return pc.setLocalDescription(answer).then(() => {
                    console.log("Created and set answer in fallback handler.");
                    emitSignal({
                      signalData: pc.localDescription,
                      to: peerUser._id,
                      from: {
                        _id: currentUser._id,
                        username: currentUser.username,
                        avatar: currentUser.avatar,
                      },
                    });
                    console.log("Emitted answer in fallback handler.");
                  });
                } else {
                  return Promise.resolve();
                }
              })
              .then(() => {
                processQueuedIceCandidates(pc);
              })
              .catch((error) => {
                console.error(
                  "Error processing signal in unexpected state (fallback):",
                  error,
                );
                if (error instanceof DOMException) {
                  console.error(
                    `DOMException Name: ${error.name}, Message: ${error.message}`,
                  );
                }
                dispatch(
                  setCallErrorAction({
                    message: "Failed to process signal in unexpected state.",
                    type: "set_remote_description_unexpected_error",
                    detail: error.message,
                  }),
                );
              })
              .finally(() => {
                isNegotiating = false;
              });
          } else {
            console.warn(
              "Ignoring received signal in fallback handler because PC invalid.",
            );
            isNegotiating = false;
          }
        }
      } catch (error) {
        console.error(
          "Error creating RTCSessionDescription or processing signal:",
          error,
        );
        dispatch(
          setCallErrorAction({
            message: "Invalid signal format.",
            type: "invalid_signal_format",
            detail: error.message,
          }),
        );
        handleEndCall(true);
        isNegotiating = false;
      }
    } else if (peerSignal && typeof peerSignal === "object") {
      if (!pc || pc.signalingState === "closed") {
        console.log(
          `PC not ready for signal (${
            peerSignal.type || "candidate"
          }), clearing from state.`,
        );
      } else if (peerSignal.candidate) {
        console.log(`Received ICE candidate while PC not ready. Queueing.`);
        processQueuedIceCandidates(peerSignal.candidate);
      } else if (peerSignal.type && !isReceivingCall) {
        console.warn(
          `Received SDP signal (${peerSignal.type}) while PC not ready and not in receiving state. Ignoring.`,
        );
      } else {
        console.log(
          `Received unknown signal type while PC not ready.`,
          peerSignal,
        );
      }
    }
  }, [
    isModalOpen,
    peerSignal,
    peerUser,
    currentUser,
    dispatch,
    emitSignal,
    processQueuedIceCandidates,
    handleEndCall,
    isReceivingCall,
    peerConnection,
    isNegotiating,
  ]);

  useEffect(() => {
    console.log("Status/Ringing Effect running. State:", {
      isCallInProgress,
      isMakingCall,
      isReceivingCall,
      callError,
      peerUser,
    });

    if (!isMakingCall || isCallInProgress || callError) {
      console.log("Stopping caller ringing.");
      setIsRingingCaller(false);
    }

    if (!isReceivingCall || isCallInProgress || callError) {
      console.log("Stopping recipient ringing.");
      setIsRingingRecipient(false);
    }

    if (callError) {
      console.log("Setting status to Call Ended with Error.");
      setCallStatus(
        `Call Ended: ${callError.message || callError.detail || "Error"}`,
      );
    } else if (isCallInProgress) {
      console.log("Setting status to Connected.");
      setCallStatus("Connected");
    } else if (isMakingCall) {
      console.log("Setting status to Ringing (Making).");
      setCallStatus("Ringing...");
    } else if (isReceivingCall) {
      console.log("Setting status to Incoming Call (Receiving).");
      setCallStatus(`Incoming call from ${peerUser?.username || "Unknown"}...`);
    } else {
      console.log("Setting status to Call Ended (Default).");
      setCallStatus("Call Ended");
    }
  }, [
    isCallInProgress,
    isMakingCall,
    isReceivingCall,
    callError,
    peerUser?.username,
  ]);

  useEffect(() => {
    console.log("Recipient Ringing Effect running. State:", {
      isReceivingCall,
      callError,
      peerSignal,
    });

    if (isReceivingCall && !callError && peerSignal?.type === "offer") {
      console.log("Starting recipient ringing due to incoming offer.");
      setIsRingingRecipient(true);
    }
  }, [isReceivingCall, callError, peerSignal, setIsRingingRecipient]);

  useEffect(() => {
    if (callError && callError.type === "timeout") {
      console.log(`Frontend detected call timeout state: ${callError.message}`);
      setIsRingingCaller(false);
    }
  }, [callError, setIsRingingCaller]);

  useEffect(() => {
    return () => {
      console.log(
        "CallModal cleanup effect running (component unmounting or effect re-running).",
      );

      setIsRingingCaller(false);
      setIsRingingRecipient(false);

      if (localStream) {
        console.log("Stopping local stream tracks during cleanup.");
        localStream.getTracks().forEach((track) => {
          console.log(`Stopping track: ${track.kind}: ${track.id}`);
          try {
            track.stop();
          } catch (e) {
            console.warn("Error stopping track:", e);
          }
        });
      }
      localStream = null;

      if (peerConnection) {
        console.log("Closing peer connection during cleanup.");
        try {
          peerConnection.close();
        } catch (e) {
          console.warn("Error closing PC:", e);
        }
      }

      peerConnection = null;
      localAudioTransceiver = null;
      localVideoTransceiver = null;
      isNegotiating = false;

      if (typeof window !== "undefined" && window.queuedIceCandidates) {
        console.log("Clearing queued ICE candidates during cleanup.");
        window.queuedIceCandidates = [];
      }

      dispatch(setLocalStreamAction(null));
      dispatch(setRemoteStreamAction(null));

      setInitialOfferSent(false);
      setIsMuted(false);
      setIsCameraOff(true);

      setCallStatus("Connecting...");

      console.log("CallModal cleanup complete.");
    };
  }, [
    dispatch,
    setLocalStreamAction,
    setRemoteStreamAction,
    setIsRingingCaller,
    setIsRingingRecipient,
    setHasAudioCapability,
    setHasVideoCapability,
    setCallStatus,
    setIsMuted,
    setIsCameraOff,
    setInitialOfferSent,
  ]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.currentPeerConnection = peerConnection;
    }
  }, [peerConnection]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.currentLocalStream = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (!navigator.mediaDevices) {
      console.warn(
        "navigator.mediaDevices is not available. Cannot enumerate devices (requires HTTPS or localhost).",
      );
      setHasVideoCapability(false);
      setHasAudioCapability(false);

      return;
    }

    console.log("Checking media device capability...");
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const hasVideo = devices.some((device) => device.kind === "videoinput");
        const hasAudio = devices.some((device) => device.kind === "audioinput");
        setHasVideoCapability(hasVideo);
        setHasAudioCapability(hasAudio);
        console.log(
          `enumerateDevices detected: Video capability: ${hasVideo}, Audio capability: ${hasAudio}`,
        );
      })
      .catch((err) => {
        console.error("Error enumerating devices:", err);
        setHasVideoCapability(false);
        setHasAudioCapability(false);
      });
  }, [setHasAudioCapability, setHasVideoCapability]);

  useEffect(() => {
    const audio = callerRingingAudioRef.current;
    if (audio) {
      if (isRingingCaller) {
        audio.loop = true;
        audio.currentTime = 0;
        audio
          .play()
          .catch((e) =>
            console.warn("Failed to play caller ringing audio:", e),
          );
        console.log("Playing caller ringing audio.");
      } else {
        audio.pause();
        audio.currentTime = 0;
        console.log("Stopping caller ringing audio.");
      }
    }
    return () => {
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
    };
  }, [isRingingCaller]);

  useEffect(() => {
    const audio = incomingRingingAudioRef.current;
    if (audio) {
      if (isRingingRecipient) {
        audio.loop = true;
        audio.currentTime = 0;
        audio
          .play()
          .catch((e) =>
            console.warn("Failed to play incoming ringing audio:", e),
          );
        console.log("Playing incoming ringing audio.");
      } else {
        audio.pause();
        audio.currentTime = 0;
        console.log("Stopping incoming ringing audio.");
      }
    }
    return () => {
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
    };
  }, [isRingingRecipient, incoming_ringing]);

  if (!isModalOpen && !callError) {
    return null;
  }

  const isLocalVideoVisible =
    !isCameraOff &&
    hasVideoCapability &&
    localVideoTransceiver?.sender?.track?.enabled &&
    !localVideoTransceiver?.sender?.track?.stopped;

  const isRemoteVideoShowing =
    (isCallInProgress || isMakingCall) &&
    remoteStream?.getVideoTracks().some((track) => track.enabled);

  return (
    <>
      <audio ref={callerRingingAudioRef} src={caller_ringing} preload="auto" />
      <audio
        ref={incomingRingingAudioRef}
        src={incoming_ringing}
        preload="auto"
      />
      <audio ref={callEndedAudioRef} src={call_ended} preload="auto" />

      <Modal
        open={isModalOpen}
        aria-labelledby="call-modal-title"
        aria-describedby="call-modal-description"
        keepMounted
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: "rgba(0,0,0,0.85)",
          backdropFilter: "blur(10px)",
        }}
        onClose={() => {
          if (!callError) {
            handleEndCall(true);
          }
        }}
      >
        <Box
          sx={{
            position: "relative",
            width: "100%",
            height: "100%",
            bgcolor: "#0a0a0f",
            border: "none",
            outline: "none",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            background: isCallInProgress
              ? "linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 50%, #0f0f1a 100%)"
              : "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
          }}
        >
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{
              width: isCallInProgress || isMakingCall ? "100%" : "0%",
              height: isCallInProgress || isMakingCall ? "100%" : "0%",
              objectFit: "contain",
              backgroundColor: "black",
              opacity: isRemoteVideoShowing ? 1 : 0,
              transition: "opacity 0.5s ease-in-out",
              zIndex: 1,
            }}
          />

          {(isCallInProgress || isMakingCall || isReceivingCall) &&
            !callError &&
            !isRemoteVideoShowing && (
              <Box
                sx={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  bgcolor: "rgba(10, 10, 15, 0.9)",
                  color: "white",
                  zIndex: 5,
                  opacity: 1,
                  pointerEvents: "none",
                }}
              >
                <Box
                  sx={{
                    width: 140,
                    height: 140,
                    borderRadius: "50%",
                    padding: 1,
                    background:
                      "linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #6366f1 100%)",
                    mb: 3,
                    boxShadow: "0 0 40px rgba(99, 102, 241, 0.4)",
                  }}
                >
                  <Avatar
                    src={peerUser?.avatar}
                    alt={peerUser?.username}
                    sx={{ width: "100%", height: "100%" }}
                  />
                </Box>
                <Typography
                  variant="h4"
                  sx={{
                    fontWeight: 600,
                    mb: 1,
                    textShadow: "0 2px 10px rgba(0,0,0,0.5)",
                  }}
                >
                  {peerUser?.username || "Connecting..."}
                </Typography>

                {(isCallInProgress || isMakingCall) && (
                  <Typography
                    variant="subtitle1"
                    sx={{ color: "rgba(255,255,255,0.7)", mt: 1 }}
                  >
                    {callStatus}
                  </Typography>
                )}

                {isCallInProgress && callDuration > 0 && (
                  <Typography
                    variant="body2"
                    sx={{
                      color: "rgba(255,255,255,0.6)",
                      mt: 1,
                      fontWeight: 600,
                      px: 1.5,
                      py: 0.5,
                      bgcolor: "rgba(255,255,255,0.1)",
                      borderRadius: 2,
                    }}
                  >
                    {formatDuration(callDuration)}
                  </Typography>
                )}

                {isCallInProgress && !remoteStream?.getVideoTracks().length && (
                  <VideocamOff sx={{ mt: 3, fontSize: "3rem", opacity: 0.5 }} />
                )}
              </Box>
            )}

          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            style={{
              position: "absolute",
              bottom: 130,
              right: 20,
              width: isLocalVideoVisible ? 180 : 0,
              height: isLocalVideoVisible ? 135 : 0,
              objectFit: "cover",
              borderRadius: 12,
              border: "2px solid rgba(255,255,255,0.2)",
              zIndex: 10,
              backgroundColor: "#1a1a2e",
              transition:
                "width 0.3s ease-in-out, height 0.3s ease-in-out, opacity 0.3s ease-in-out",
              opacity: isLocalVideoVisible ? 1 : 0,
              boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
            }}
          />

{!isLocalVideoVisible &&
            (isMakingCall || isCallInProgress || isReceivingCall) &&
            !callError &&
            (isMakingCall || isCallInProgress) && (
              <Box
                sx={{
                  position: "absolute",
                  bottom: 130,
                  right: 20,
                  width: 180,
                  height: 135,
                  bgcolor: "#1a1a2e",
                  borderRadius: 12,
                  zIndex: 10,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "white",
                  border: "2px solid rgba(255,255,255,0.15)",
                  opacity: 1,
                  boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
                }}
              >
                <Avatar
                  src={currentUser?.avatar}
                  alt={currentUser?.username}
                  sx={{ width: 50, height: 50, mb: 1, border: "2px solid rgba(255,255,255,0.2)" }}
                />
                <Typography variant="caption" sx={{ fontWeight: 500 }}>
                  {currentUser?.username}
                </Typography>
                <Box sx={{ display: "flex", gap: 1, mt: 0.5 }}>
                  {hasVideoCapability && isCameraOff && (
                    <VideocamOff sx={{ fontSize: "1rem", color: "rgba(255,255,255,0.5)" }} />
                  )}
                  {isMuted && <MicOff sx={{ fontSize: "1rem", color: "#ef4444" }} />}
                </Box>
              </Box>
            )}

          {!callError && !(isRingingCaller || isRingingRecipient) && (
            <Box
              sx={{
                position: "absolute",
                top: 20,
                left: 20,
                color: "white",
                textAlign: "left",
                zIndex: 10,
                textShadow: "1px 1px 3px rgba(0,0,0,0.5)",
              }}
            >
              <Typography variant="h5" sx={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 1.5 }}>
                {peerUser?.username || "Unknown User"}
                <Box
                  sx={{
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    bgcolor: connectionQuality === "good" ? "#22c55e" : connectionQuality === "checking" ? "#eab308" : "#ef4444",
                    boxShadow: connectionQuality === "good" ? "0 0 8px #22c55e" : connectionQuality === "checking" ? "0 0 8px #eab308" : "0 0 8px #ef4444",
                    animation: connectionQuality === "checking" ? "pulse 1.5s infinite" : "none",
                    "@keyframes pulse": {
                      "0%, 100%": { opacity: 1 },
                      "50%": { opacity: 0.5 },
                    },
                  }}
                />
              </Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mt: 0.5 }}>
                <Typography variant="subtitle1" sx={{ color: "rgba(255,255,255,0.7)" }}>
                  {callStatus}
                </Typography>
                {isCallInProgress && callDuration > 0 && (
                  <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.7)", fontWeight: 600, px: 1.5, py: 0.25, bgcolor: "rgba(255,255,255,0.15)", borderRadius: 1 }}>
                    {formatDuration(callDuration)}
                  </Typography>
                )}
              </Box>
            </Box>
          )}

          {(isRingingCaller || isRingingRecipient) && !callError && (
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 20,
                color: "white",
                textAlign: "center",
                textShadow: "1px 1px 3px rgba(0,0,0,0.8)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 2,
              }}
            >
              <Box
                sx={{
                  width: 160,
                  height: 160,
                  borderRadius: "50%",
                  padding: 3,
                  background: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #6366f1 100%)",
                  boxShadow: "0 0 60px rgba(99, 102, 241, 0.5)",
                  animation: "ringPulse 2s infinite",
                  "@keyframes ringPulse": {
                    "0%, 100%": {
                      transform: "scale(1)",
                      boxShadow: "0 0 60px rgba(99, 102, 241, 0.5)",
                    },
                    "50%": {
                      transform: "scale(1.05)",
                      boxShadow: "0 0 80px rgba(99, 102, 241, 0.7)",
                    },
                  },
                }}
              >
                <Avatar
                  src={peerUser?.avatar}
                  alt={peerUser?.username}
                  sx={{ width: "100%", height: "100%" }}
                />
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 600 }}>
                {isRingingCaller
                  ? `Calling ${peerUser?.username || "Unknown"}...`
                  : `Incoming Call from ${peerUser?.username || "Unknown"}...`}
              </Typography>

              {(isMakingCall || isReceivingCall) && (
                <Box sx={{ display: "flex", gap: 1, mt: 1 }}>
                  {[0, 1, 2].map((i) => (
                    <Box
                      key={i}
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        bgcolor: "white",
                        animation: `dotsBounce 1.4s infinite ease-in-out both`,
                        animationDelay: `${i * 0.16}s`,
                        "@keyframes dotsBounce": {
                          "0%, 80%, 100%": { transform: "scale(0.6)", opacity: 0.5 },
                          "40%": { transform: "scale(1)", opacity: 1 },
                        },
                      }}
                    />
                  ))}
                </Box>
              )}
            </Box>
          )}

          <IconButton
            sx={{
              position: "absolute",
              top: 10,
              right: 10,
              color: "white",
              zIndex: 10,
              bgcolor: "rgba(0,0,0,0.3)",
              "&:hover": { bgcolor: "rgba(0,0,0,0.5)" },
            }}
            onClick={() => {
              /* Optional: handleCloseModal logic if needed, or just let bottom buttons handle it */
            }}
            style={{ display: "none" }}
          >
            <Close />
          </IconButton>

          {(isMakingCall || isCallInProgress || isReceivingCall) &&
            !callError && (
              <Box
                sx={{
                  position: "absolute",
                  bottom: 30,
                  left: "50%",
                  transform: "translateX(-50%)",
                  display: "flex",
                  gap: 1.5,
                  zIndex: 10,
                  bgcolor: "rgba(20, 20, 30, 0.75)",
                  backdropFilter: "blur(16px)",
                  borderRadius: 3,
                  p: 1.5,
                  border: "1px solid rgba(255,255,255,0.08)",
                  boxShadow: "0 8px 32px rgba(0, 0, 0, 0.4)",
                }}
              >
                {(isMakingCall || isCallInProgress) && (
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                    <IconButton
                      color="inherit"
                      onClick={handleToggleMute}
                      sx={{
                        width: 52,
                        height: 52,
                        color: "white",
                        bgcolor: isMuted ? "#ef4444" : "rgba(255,255,255,0.1)",
                        border: isMuted ? "none" : "1px solid rgba(255,255,255,0.1)",
                        transition: "all 0.2s ease",
                        "&:hover": {
                          bgcolor: isMuted ? "#dc2626" : "rgba(255,255,255,0.2)",
                        },
                      }}
                      aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
                      disabled={!hasAudioCapability || !localAudioTransceiver?.sender?.track}
                    >
                      {isMuted ? <MicOff /> : <Mic />}
                    </IconButton>
                    <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.6)", fontSize: "0.65rem" }}>
                      {isMuted ? "Unmute" : "Mute"}
                    </Typography>
                  </Box>
                )}

                {hasVideoCapability && (isMakingCall || isCallInProgress) && (
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                    <IconButton
                      color="inherit"
                      onClick={handleToggleVideo}
                      sx={{
                        width: 52,
                        height: 52,
                        color: "white",
                        bgcolor: isCameraOff ? "#6366f1" : "rgba(255,255,255,0.1)",
                        border: "1px solid rgba(255,255,255,0.1)",
                        transition: "all 0.2s ease",
                        "&:hover": {
                          bgcolor: isCameraOff ? "#4f46e5" : "rgba(255,255,255,0.2)",
                        },
                      }}
                      aria-label={isCameraOff ? "Turn camera on" : "Turn camera off"}
                      disabled={(!isCallInProgress && !isMakingCall) || (!isCameraOff && !localVideoTransceiver?.sender?.track)}
                    >
                      {isCameraOff ? <VideocamOff /> : <VideocamIcon />}
                    </IconButton>
                    <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.6)", fontSize: "0.65rem" }}>
                      {isCameraOff ? "Start Video" : "Stop Video"}
                    </Typography>
                  </Box>
                )}

                {(isMakingCall || isCallInProgress) && (
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                    <IconButton
                      color="inherit"
                      onClick={handleToggleScreenShare}
                      sx={{
                        width: 52,
                        height: 52,
                        color: "white",
                        bgcolor: isScreenSharing ? "#10b981" : "rgba(255,255,255,0.1)",
                        border: "1px solid rgba(255,255,255,0.1)",
                        transition: "all 0.2s ease",
                        "&:hover": {
                          bgcolor: isScreenSharing ? "#059669" : "rgba(255,255,255,0.2)",
                        },
                      }}
                      aria-label={isScreenSharing ? "Stop screen sharing" : "Share screen"}
                      disabled={!isCallInProgress}
                    >
                      {isScreenSharing ? <StopScreenShare /> : <ScreenShare />}
                    </IconButton>
                    <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.6)", fontSize: "0.65rem" }}>
                      {isScreenSharing ? "Stop Share" : "Share Screen"}
                    </Typography>
                  </Box>
                )}

                {(isMakingCall || isCallInProgress) && (
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                    <IconButton
                      color="error"
                      onClick={() => handleEndCall(true)}
                      sx={{
                        width: 52,
                        height: 52,
                        bgcolor: "#dc2626",
                        color: "white",
                        border: "none",
                        transition: "all 0.2s ease",
                        "&:hover": {
                          bgcolor: "#b91c1c",
                          transform: "scale(1.05)",
                        },
                      }}
                      aria-label="Hang up"
                    >
                      <CallEnd />
                    </IconButton>
                    <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.6)", fontSize: "0.65rem" }}>
                      End
                    </Typography>
                  </Box>
                )}

                {isReceivingCall && (
                  <>
                    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                      <IconButton
                        color="error"
                        onClick={handleRejectCall}
                        sx={{
                          width: 52,
                          height: 52,
                          bgcolor: "#dc2626",
                          color: "white",
                          border: "none",
                          transition: "all 0.2s ease",
                          "&:hover": {
                            bgcolor: "#b91c1c",
                            transform: "scale(1.05)",
                          },
                        }}
                        aria-label="Reject Call"
                      >
                        <CallEnd />
                      </IconButton>
                      <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.6)", fontSize: "0.65rem" }}>
                        Decline
                      </Typography>
                    </Box>

                    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
                      <IconButton
                        color="success"
                        onClick={handleAcceptCall}
                        sx={{
                          width: 52,
                          height: 52,
                          bgcolor: "#22c55e",
                          color: "white",
                          border: "none",
                          transition: "all 0.2s ease",
                          "&:hover": {
                            bgcolor: "#16a34a",
                            transform: "scale(1.05)",
                          },
                        }}
                        aria-label="Accept Call"
                        disabled={!hasAudioCapability}
                      >
                        <Call />
                      </IconButton>
                      <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.6)", fontSize: "0.65rem" }}>
                        Accept
                      </Typography>
                    </Box>
                  </>
                )}

                {/* {(isRingingCaller || isRingingRecipient) && (
                  <IconButton
                    color="inherit"
                    sx={{ color: "white" }}
                    onClick={toggleRingingMute}
                  >
                    {isRingingMuted ? <VolumeOff /> : <VolumeUp />}
                  </IconButton>
                )} */}
              </Box>
            )}

          {callStatus === "Connecting..." &&
          !callError &&
          !(isRingingCaller || isRingingRecipient) && (
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 5,
              }}
            >
              <CircularProgress color="primary" size={60} />
            </Box>
          )}

          {callError && (
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 15,
                p: 4,
                bgcolor: "rgba(20, 20, 30, 0.95)",
                backdropFilter: "blur(16px)",
                color: "white",
                borderRadius: 3,
                textAlign: "center",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                maxWidth: "90%",
                boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
              }}
            >
              <Box
                sx={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  bgcolor: "rgba(239, 68, 68, 0.15)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  mx: "auto",
                  mb: 2,
                }}
              >
                <CallEnd sx={{ fontSize: 32, color: "#ef4444" }} />
              </Box>
              <Typography variant="h6" sx={{ color: "#ef4444", mb: 1, fontWeight: 600 }}>
                Call Error
              </Typography>
              <Typography sx={{ color: "rgba(255,255,255,0.7)", mb: 1 }}>
                {callError.message ||
                  callError.detail ||
                  "An unknown call error occurred."}
              </Typography>

              <Button
                variant="contained"
                sx={{
                  mt: 3,
                  bgcolor: "#ef4444",
                  color: "white",
                  px: 4,
                  "&:hover": {
                    bgcolor: "#dc2626",
                  },
                }}
                onClick={() => dispatch(clearCallStateAction())}
              >
                Close Call
              </Button>
            </Box>
          )}
        </Box>
      </Modal>
    </>
  );
};

export default CallModal;
