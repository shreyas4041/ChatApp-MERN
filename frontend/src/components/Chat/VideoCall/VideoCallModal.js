import React, { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  IconButton,
} from "@mui/material";
import CallEndIcon from "@mui/icons-material/CallEnd";
import VideocamIcon from "@mui/icons-material/Videocam";
import VideocamOffIcon from "@mui/icons-material/VideocamOff";
import MicIcon from "@mui/icons-material/Mic";
import MicOffIcon from "@mui/icons-material/MicOff";
import { useDispatch, useSelector } from "react-redux";
import Peer from "simple-peer";
import {
  emitCallUser,
  emitAnswerCall,
  emitEndCall,
  emitIceCandidate, // Ensure this is imported
} from "../../../services/socketService";
import {
  rejectCallAction,
  acceptCallAction,
  handleCallEndedSignal,
  setLocalStreamAction,
  setRemoteStreamAction,
  clearCallStateAction,
  setCallErrorAction,
} from "../../../redux/actions/callActions";
import { toast } from "react-toastify";

const VideoCallModal = ({ open, onClose }) => {
  const dispatch = useDispatch();
  const {
    isCallInProgress,
    isReceivingCall,
    isMakingCall,
    localStream,
    remoteStream,
    caller,
    callee,
    peerSignal,
    callType,
    error,
    queuedIceCandidates, // Add this to useSelector
  } = useSelector((state) => state.call);
  const { user: currentUser } = useSelector((state) => state.auth);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const [isVideoEnabled, setIsVideoEnabled] = useState(callType === "video");
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [hasRequestedStream, setHasRequestedStream] = useState(false);

  // Handle queued ICE candidates
  useEffect(() => {
    if (peerRef.current && queuedIceCandidates?.length > 0) {
      queuedIceCandidates.forEach(({ candidate }) => {
        peerRef.current
          .addIceCandidate(new RTCIceCandidate(candidate))
          .catch((e) => console.error("Error adding queued ICE candidate", e));
      });
      dispatch({ type: "CLEAR_QUEUED_ICE_CANDIDATES" });
    }
  }, [queuedIceCandidates, dispatch]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
        dispatch(setLocalStreamAction(null));
      }
      if (remoteStream) {
        remoteStream.getTracks().forEach((track) => track.stop());
        dispatch(setRemoteStreamAction(null));
      }
      dispatch(clearCallStateAction());
    };
  }, [localStream, remoteStream, dispatch]);

  // Get media stream
  useEffect(() => {
    const getMediaStream = async () => {
      try {
        setHasRequestedStream(true);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: callType === "video",
          audio: true,
        });
        dispatch(setLocalStreamAction(stream));
        if (callType === "video" && localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch (error) {
        console.error("Error accessing media devices:", error);
        let errorMessage = "Failed to access microphone or camera.";
        if (error.name === "NotAllowedError") {
          errorMessage =
            "Camera or microphone access denied. Please allow permissions.";
        } else if (error.name === "NotFoundError") {
          errorMessage = "No camera or microphone found.";
        }
        dispatch(setCallErrorAction(errorMessage));
        toast.error(errorMessage, { position: "top-right" });
        dispatch(clearCallStateAction());
        onClose();
      }
    };

    if (
      (isMakingCall || isReceivingCall) &&
      !localStream &&
      !hasRequestedStream
    ) {
      getMediaStream();
    }

    return () => {
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
        dispatch(setLocalStreamAction(null));
        setHasRequestedStream(false);
      }
    };
  }, [isMakingCall, isReceivingCall, localStream, callType, dispatch, onClose]);

  // Timeout for unanswered calls
  useEffect(() => {
    let timeout;
    if (isMakingCall && !isCallInProgress) {
      timeout = setTimeout(() => {
        dispatch(setCallErrorAction("Call timed out: No answer."));
        dispatch(rejectCallAction(callee));
        if (callee?._id) {
          emitEndCall({ to: callee._id });
        }
        onClose();
      }, 30000);
    }
    return () => clearTimeout(timeout);
  }, [isMakingCall, isCallInProgress, callee, dispatch, onClose]);

  // Set up WebRTC peer connection
  useEffect(() => {
    if (!localStream || (!isMakingCall && !isReceivingCall)) return;

    const peer = new Peer({
      initiator: isMakingCall,
      trickle: false,
      stream: localStream,
      config: {
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      },
    });

    peerRef.current = peer;

    peer.on("signal", (signalData) => {
      if (isMakingCall) {
        emitCallUser({
          userToCallId: callee?._id,
          signalData,
          from: currentUser,
        });
      } else if (isReceivingCall && peerSignal) {
        peer.signal(peerSignal);
      }
    });

    peer.on("stream", (stream) => {
      dispatch(setRemoteStreamAction(stream));
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = stream;
      }
    });

    peer.on("error", (err) => {
      console.error("Peer connection error:", err);
      dispatch(setCallErrorAction(`Failed to establish call: ${err.message}`));
      dispatch(clearCallStateAction());
      onClose();
    });

    peer.on("icecandidate", (event) => {
      if (event.candidate) {
        emitIceCandidate({
          to: isMakingCall ? callee?._id : caller?._id,
          candidate: event.candidate,
        });
      }
    });

    return () => {
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
    };
  }, [
    localStream,
    isMakingCall,
    isReceivingCall,
    peerSignal,
    callee,
    caller,
    currentUser,
    dispatch,
    onClose,
  ]);

  // Update video element when remote stream changes
  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Close modal if call state is cleared
  useEffect(() => {
    if (!isMakingCall && !isReceivingCall && !isCallInProgress && open) {
      onClose();
    }
  }, [isMakingCall, isReceivingCall, isCallInProgress, open, onClose]);

  const handleAcceptCall = () => {
    if (peerRef.current && peerSignal) {
      peerRef.current.signal(peerSignal);
      dispatch(acceptCallAction(caller, peerSignal));
      emitAnswerCall({
        signalData: peerSignal,
        to: caller?._id,
        from: currentUser._id,
      });
    }
  };

  const handleRejectCall = () => {
    const peer = isMakingCall ? callee : caller;
    dispatch(rejectCallAction(peer));
    if (peer?._id) {
      emitEndCall({ to: peer._id });
    }
    onClose();
  };

  const handleEndCall = () => {
    const peer = isMakingCall ? callee : caller;
    dispatch(handleCallEndedSignal({ from: peer?._id }));
    if (peer?._id) {
      emitEndCall({ to: peer._id });
    }
    onClose();
  };

  const toggleVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoEnabled(videoTrack.enabled);
      }
    }
  };

  const toggleAudio = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioEnabled(audioTrack.enabled);
      }
    }
  };

  const getPeerUsername = (peer) => peer?.username || "Unknown User";

  return (
    <Dialog
      open={open}
      onClose={isCallInProgress ? null : handleRejectCall}
      maxWidth="md"
      fullWidth
      aria-labelledby="video-call-dialog-title"
    >
      <DialogTitle id="video-call-dialog-title">
        {error ? (
          <Typography color="error">{error}</Typography>
        ) : isCallInProgress ? (
          `${callType === "video" ? "Video" : "Audio"} Call with ${
            isMakingCall ? getPeerUsername(callee) : getPeerUsername(caller)
          }`
        ) : isReceivingCall ? (
          `Incoming ${
            callType === "video" ? "Video" : "Audio"
          } Call from ${getPeerUsername(caller)}`
        ) : (
          `Calling ${getPeerUsername(callee)}...`
        )}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {isCallInProgress && callType === "video" && (
            <Box
              sx={{ position: "relative", bgcolor: "black", borderRadius: 2 }}
            >
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted={false}
                style={{
                  width: "100%",
                  height: "auto",
                  maxHeight: "400px",
                  borderRadius: "8px",
                }}
              />
              {!remoteStream && (
                <Box
                  sx={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    bgcolor: "rgba(0,0,0,0.7)",
                    color: "white",
                  }}
                >
                  <Typography>Waiting for remote video...</Typography>
                </Box>
              )}
            </Box>
          )}
          {callType === "video" && (
            <Box
              sx={{ position: "relative", bgcolor: "black", borderRadius: 2 }}
            >
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: "100%",
                  height: "auto",
                  maxHeight: "200px",
                  borderRadius: "8px",
                }}
              />
              {!localStream && (
                <Box
                  sx={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    bgcolor: "rgba(0,0,0,0.7)",
                    color: "white",
                  }}
                >
                  <Typography>Waiting for local video...</Typography>
                </Box>
              )}
            </Box>
          )}
          {callType === "audio" && !isCallInProgress && (
            <Box sx={{ textAlign: "center", py: 4 }}>
              <Typography>
                {isMakingCall
                  ? `Initiating audio call with ${getPeerUsername(callee)}...`
                  : `Receiving audio call from ${getPeerUsername(caller)}...`}
              </Typography>
            </Box>
          )}
          {callType === "audio" && isCallInProgress && (
            <Box sx={{ textAlign: "center", py: 4 }}>
              <Typography>
                Audio call in progress with{" "}
                {isMakingCall
                  ? getPeerUsername(callee)
                  : getPeerUsername(caller)}
              </Typography>
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ justifyContent: "center", gap: 2, p: 2 }}>
        {isReceivingCall && !isCallInProgress && (
          <>
            <Button
              variant="contained"
              color="success"
              onClick={handleAcceptCall}
              aria-label="Accept call"
            >
              Accept
            </Button>
            <Button
              variant="contained"
              color="error"
              onClick={handleRejectCall}
              aria-label="Reject call"
            >
              Reject
            </Button>
          </>
        )}
        {isCallInProgress && (
          <>
            {callType === "video" && (
              <IconButton
                onClick={toggleVideo}
                color={isVideoEnabled ? "primary" : "error"}
                aria-label={isVideoEnabled ? "Turn off video" : "Turn on video"}
              >
                {isVideoEnabled ? <VideocamIcon /> : <VideocamOffIcon />}
              </IconButton>
            )}
            <IconButton
              onClick={toggleAudio}
              color={isAudioEnabled ? "primary" : "error"}
              aria-label={
                isAudioEnabled ? "Mute microphone" : "Unmute microphone"
              }
            >
              {isAudioEnabled ? <MicIcon /> : <MicOffIcon />}
            </IconButton>
            <Button
              variant="contained"
              color="error"
              startIcon={<CallEndIcon />}
              onClick={handleEndCall}
              aria-label="End call"
            >
              End Call
            </Button>
          </>
        )}
        {isMakingCall && !isCallInProgress && (
          <Button
            variant="contained"
            color="error"
            startIcon={<CallEndIcon />}
            onClick={handleRejectCall}
            aria-label="Cancel call"
          >
            Cancel
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default VideoCallModal;
