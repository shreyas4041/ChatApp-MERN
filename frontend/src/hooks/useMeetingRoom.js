import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { fetchIceServers } from "../redux/actions/callActions";
import { fetchMeetingSfuToken } from "../redux/actions/meetingActions";
import { getSocket } from "../services/socketService";
import { createBlurredVideoTrack } from "../utils/backgroundBlur";
import { createCallRecorder, uploadRecordingToVault } from "../utils/callRecorder";
import { connectSfuRoom } from "../utils/livekitRoom";
import { applyVideoLimits } from "../utils/meshVideo";

const waitForSocket = () =>
  new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      try {
        const socket = getSocket();
        if (socket.connected) return resolve(socket);
        socket.once("connect", () => resolve(socket));
      } catch (e) {
        if (Date.now() - started > 8000) return reject(new Error("Not connected to the server."));
        setTimeout(poll, 250);
      }
    };
    poll();
  });

const DEFAULT_MEDIA = {
  muted: false,
  cameraOff: true,
  sharingScreen: false,
  handRaised: false,
};

export default function useMeetingRoom(code) {
  const dispatch = useDispatch();
  const iceServersRef = useRef([]);
  // "idle" | "waiting" | "joining" | "joined" | "ended" | "replaced" | "kicked" | "rejected" | "disconnected" | "error"
  const [phase, setPhase] = useState("idle");
  const [endSummary, setEndSummary] = useState(null);
  const [error, setError] = useState("");
  const [participants, setParticipants] = useState({});
  const [waitingList, setWaitingList] = useState([]);
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [polls, setPolls] = useState([]);
  const [breakouts, setBreakouts] = useState([]);
  const [strokes, setStrokes] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [self, setSelf] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [localMedia, setLocalMedia] = useState(DEFAULT_MEDIA);
  const [previewStream, setPreviewStream] = useState(null);
  const [hasCamera, setHasCamera] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const [blurEnabled, setBlurEnabled] = useState(false);
  const [backgroundMode, setBackgroundMode] = useState("blur");
  const [customBgUrl, setCustomBgUrl] = useState(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [selectedDevices, setSelectedDevices] = useState({ audioInput: "", videoInput: "" });
  const [transportMode, setTransportMode] = useState("mesh");

  const [socket, setSocket] = useState(null);
  const socketRef = useRef(null);
  const peersRef = useRef(new Map());
  const sfuRoomRef = useRef(null);
  const sfuModeRef = useRef(false);
  const audioTrackRef = useRef(null);
  const cameraTrackRef = useRef(null);
  const blurredTrackRef = useRef(null);
  const blurStopRef = useRef(null);
  const screenTrackRef = useRef(null);
  const recorderRef = useRef(null);
  const mediaRef = useRef(DEFAULT_MEDIA);
  const joinedRef = useRef(false);

  const activeCameraTrack = () => blurredTrackRef.current || cameraTrackRef.current;

  const updateParticipant = useCallback((userId, patch) => {
    setParticipants((prev) => ({
      ...prev,
      [userId]: { ...(prev[userId] || { media: DEFAULT_MEDIA }), ...patch },
    }));
  }, []);

  // Fit the video we send to the number of people we are sending it to.
  const tuneOutgoingVideo = useCallback(() => {
    const peerCount = peersRef.current.size;
    const sharingScreen = Boolean(screenTrackRef.current);
    peersRef.current.forEach(({ videoSender }) => {
      applyVideoLimits(videoSender, peerCount, sharingScreen).catch(() => {});
    });
  }, []);

  const removeParticipant = useCallback((userId) => {
    const peer = peersRef.current.get(userId);
    if (peer) {
      peer.pc.close();
      peersRef.current.delete(userId);
      tuneOutgoingVideo();
    }
    setParticipants((prev) => {
      const { [userId]: _removed, ...rest } = prev;
      return rest;
    });
  }, [tuneOutgoingVideo]);

  const rebuildPreview = useCallback(() => {
    const video =
      screenTrackRef.current ||
      (!mediaRef.current.cameraOff ? blurredTrackRef.current || cameraTrackRef.current : null);
    const tracks = [audioTrackRef.current, video].filter(Boolean);
    setPreviewStream(tracks.length ? new MediaStream(tracks) : null);
  }, []);

  const replaceOutgoingVideo = useCallback((track) => {
    peersRef.current.forEach(({ videoSender }) => {
      videoSender?.replaceTrack(track || null).catch(() => {});
    });
    if (track) {
      sfuRoomRef.current?.replaceTrack("video", track).catch(() => {});
    }
    tuneOutgoingVideo();
  }, [tuneOutgoingVideo]);

  // `video: false` joins with the microphone only (channel huddles).
  const startLocalMedia = useCallback(async ({ video = true } = {}) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Your browser can't access a camera or microphone here (HTTPS is required).");
      return;
    }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video });
    } catch {
      const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
      const videoOnly = video
        ? await navigator.mediaDevices.getUserMedia({ video: true }).catch(() => null)
        : null;
      stream = new MediaStream([
        ...(audioOnly?.getAudioTracks() || []),
        ...(videoOnly?.getVideoTracks() || []),
      ]);
    }

    audioTrackRef.current = stream.getAudioTracks()[0] || null;
    cameraTrackRef.current = stream.getVideoTracks()[0] || null;
    setHasMic(Boolean(audioTrackRef.current));
    setHasCamera(Boolean(cameraTrackRef.current));

    const next = {
      ...mediaRef.current,
      cameraOff: !cameraTrackRef.current,
      muted: !audioTrackRef.current,
    };
    mediaRef.current = next;
    setLocalMedia(next);
    rebuildPreview();
  }, [rebuildPreview]);

  const stopLocalMedia = useCallback(() => {
    blurStopRef.current?.();
    blurStopRef.current = null;
    blurredTrackRef.current = null;
    setBlurEnabled(false);

    if (recorderRef.current) {
      recorderRef.current.stopAndDownload().catch(() => {});
      recorderRef.current = null;
      setRecording(false);
    }

    [audioTrackRef, cameraTrackRef, screenTrackRef].forEach((ref) => {
      ref.current?.stop();
      ref.current = null;
    });
    setPreviewStream(null);
  }, []);

  const publishMedia = useCallback((patch) => {
    const next = { ...mediaRef.current, ...patch };
    mediaRef.current = next;
    setLocalMedia(next);
    if (joinedRef.current) socketRef.current?.emit("meeting:media", next);
  }, []);

  const toggleMute = useCallback(() => {
    const track = audioTrackRef.current;
    if (!track) return;
    const muted = !mediaRef.current.muted;
    track.enabled = !muted;
    publishMedia({ muted });
  }, [publishMedia]);

  const applyBackgroundMode = useCallback(
    (mode, imageUrl = customBgUrl) => {
      setBackgroundMode(mode);
      if (imageUrl && mode === "custom") setCustomBgUrl(imageUrl);
      if (!cameraTrackRef.current) {
        toast.info("Turn on your camera first to use background effects.");
        return;
      }
      blurStopRef.current?.();
      const { track, stop } = createBlurredVideoTrack(cameraTrackRef.current, mode, imageUrl);
      blurStopRef.current = stop;
      blurredTrackRef.current = track;
      setBlurEnabled(true);
      if (!screenTrackRef.current && !mediaRef.current.cameraOff) {
        replaceOutgoingVideo(track);
      }
      rebuildPreview();
    },
    [customBgUrl, rebuildPreview, replaceOutgoingVideo],
  );

  const applyCustomBackground = useCallback(
    (file) => {
      if (!file) return;
      const url = URL.createObjectURL(file);
      applyBackgroundMode("custom", url);
    },
    [applyBackgroundMode],
  );

  const toggleBackgroundBlur = useCallback(() => {
    if (blurEnabled) {
      blurStopRef.current?.();
      blurStopRef.current = null;
      blurredTrackRef.current = null;
      setBlurEnabled(false);
      if (!screenTrackRef.current && !mediaRef.current.cameraOff) {
        replaceOutgoingVideo(cameraTrackRef.current);
      }
      rebuildPreview();
      return;
    }
    applyBackgroundMode(backgroundMode);
  }, [applyBackgroundMode, backgroundMode, blurEnabled, rebuildPreview, replaceOutgoingVideo]);

  const toggleCamera = useCallback(async () => {
    const turningOn = mediaRef.current.cameraOff;
    if (turningOn && !cameraTrackRef.current) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        cameraTrackRef.current = stream.getVideoTracks()[0];
        setHasCamera(true);
      } catch {
        setError("Couldn't access your camera.");
        return;
      }
    }
    const track = cameraTrackRef.current;
    if (!track) return;

    track.enabled = turningOn;
    if (!screenTrackRef.current) {
      replaceOutgoingVideo(turningOn ? activeCameraTrack() : null);
    }
    publishMedia({ cameraOff: !turningOn });
    rebuildPreview();
  }, [publishMedia, rebuildPreview, replaceOutgoingVideo]);

  const stopScreenShare = useCallback(() => {
    const screen = screenTrackRef.current;
    if (!screen) return;
    screen.onended = null;
    screen.stop();
    screenTrackRef.current = null;

    const cam = activeCameraTrack();
    replaceOutgoingVideo(cam && !mediaRef.current.cameraOff ? cam : null);
    publishMedia({ sharingScreen: false });
    rebuildPreview();
  }, [publishMedia, rebuildPreview, replaceOutgoingVideo]);

  const startScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError("Screen sharing isn't supported in this browser.");
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = display.getVideoTracks()[0];
      if (!track) return;
      track.onended = () => stopScreenShare();
      screenTrackRef.current = track;
      replaceOutgoingVideo(track);
      publishMedia({ sharingScreen: true });
      rebuildPreview();
    } catch (err) {
      if (err?.name !== "NotAllowedError") setError("Couldn't start screen sharing.");
    }
  }, [publishMedia, rebuildPreview, replaceOutgoingVideo, stopScreenShare]);

  const toggleScreenShare = useCallback(() => {
    if (screenTrackRef.current) stopScreenShare();
    else startScreenShare();
  }, [startScreenShare, stopScreenShare]);

  const toggleRaiseHand = useCallback(() => {
    const raised = !mediaRef.current.handRaised;
    publishMedia({ handRaised: raised });
    socketRef.current?.emit("meeting:raise-hand", { raised });
  }, [publishMedia]);

  const sendChat = useCallback((text) => {
    if (!text?.trim()) return;
    socketRef.current?.emit("meeting:chat", { text: text.trim() });
  }, []);

  const sendReaction = useCallback((emoji) => {
    socketRef.current?.emit("meeting:reaction", { emoji });
  }, []);

  const createMeetingPoll = useCallback((question, options) => {
    socketRef.current?.emit("meeting:poll-create", { question, options });
  }, []);

  const voteMeetingPoll = useCallback((pollId, optionIndex) => {
    socketRef.current?.emit("meeting:poll-vote", { pollId, optionIndex });
  }, []);

  const createBreakouts = useCallback((count = 2) => {
    socketRef.current?.emit("meeting:breakout-create", { count });
  }, []);

  const joinBreakout = useCallback((roomId) => {
    socketRef.current?.emit("meeting:breakout-join", { roomId });
  }, []);

  const closeBreakouts = useCallback(() => {
    socketRef.current?.emit("meeting:breakout-close");
  }, []);

  // Host controls
  const toggleWaitingRoom = useCallback((enabled) => {
    socketRef.current?.emit("meeting:toggle-waiting-room", { enabled });
  }, []);
  const admitGuest = useCallback((userId) => {
    socketRef.current?.emit("meeting:admit", { userId });
  }, []);
  const rejectGuest = useCallback((userId) => {
    socketRef.current?.emit("meeting:reject", { userId });
  }, []);
  const muteAll = useCallback(() => {
    socketRef.current?.emit("meeting:mute-all");
  }, []);
  const muteParticipant = useCallback((userId) => {
    socketRef.current?.emit("meeting:mute-participant", { userId });
  }, []);
  const kickParticipant = useCallback((userId) => {
    socketRef.current?.emit("meeting:kick", { userId });
  }, []);

  const switchMic = useCallback(
    async (deviceId) => {
      if (!navigator.mediaDevices?.getUserMedia || !deviceId) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: deviceId } },
        });
        const track = stream.getAudioTracks()[0];
        if (!track) return;
        track.enabled = !mediaRef.current.muted;
        audioTrackRef.current?.stop();
        audioTrackRef.current = track;
        setHasMic(true);
        setSelectedDevices((prev) => ({ ...prev, audioInput: deviceId }));
        peersRef.current.forEach(({ audioSender }) => {
          audioSender?.replaceTrack(track).catch(() => {});
        });
        sfuRoomRef.current?.replaceTrack("audio", track).catch(() => {});
        rebuildPreview();
      } catch {
        toast.error("Couldn't switch microphone.");
      }
    },
    [rebuildPreview],
  );

  const switchCamera = useCallback(
    async (deviceId) => {
      if (!navigator.mediaDevices?.getUserMedia || !deviceId) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: deviceId } },
        });
        const track = stream.getVideoTracks()[0];
        if (!track) return;
        track.enabled = !mediaRef.current.cameraOff;
        cameraTrackRef.current?.stop();
        cameraTrackRef.current = track;
        setHasCamera(true);

        let outgoing = track;
        if (blurEnabled) {
          blurStopRef.current?.();
          const blurred = createBlurredVideoTrack(track);
          blurStopRef.current = blurred.stop;
          blurredTrackRef.current = blurred.track;
          outgoing = blurred.track;
        }
        setSelectedDevices((prev) => ({ ...prev, videoInput: deviceId }));
        if (!screenTrackRef.current && !mediaRef.current.cameraOff) {
          replaceOutgoingVideo(outgoing);
        }
        rebuildPreview();
      } catch {
        toast.error("Couldn't switch camera.");
      }
    },
    [blurEnabled, rebuildPreview, replaceOutgoingVideo],
  );

  // Recording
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
          const participantIds = Object.keys(participants).filter(Boolean);
          await uploadRecordingToVault({
            blob: result.blob,
            title: `Meeting (${code})`,
            sourceType: "meeting",
            duration: result.duration || 0,
            participants: participantIds,
          });
          toast.success("Recording downloaded & saved to your Vault!");
        } catch {
          toast.success("Recording downloaded locally!");
        }
      } else {
        toast.success("Recording saved!");
      }
      return;
    }
    try {
      const remoteStreams = Object.values(participants)
        .map((p) => p.stream)
        .filter(Boolean);
      const streams = [previewStream, ...remoteStreams].filter(Boolean);
      const videoTrack =
        screenTrackRef.current ||
        Object.values(participants).find((p) => p.stream?.getVideoTracks().length)?.stream?.getVideoTracks()[0] ||
        (!mediaRef.current.cameraOff ? activeCameraTrack() : null);

      recorderRef.current = createCallRecorder({ streams, videoTrack });
      setRecording(true);
      toast.info("Recording started.");
    } catch (err) {
      toast.error(err.message || "Could not start recording.");
    }
  }, [code, recording, participants, previewStream]);

  // ---------- whiteboard ----------
  const addStroke = useCallback((stroke) => {
    setStrokes((prev) => [...prev.slice(-499), stroke]);
    socketRef.current?.emit("meeting:board-stroke", stroke);
  }, []);
  const clearBoard = useCallback(() => socketRef.current?.emit("meeting:board-clear"), []);
  const getPeerConnections = useCallback(() => [...peersRef.current.values()].map((p) => p.pc), []);

  // ---------- peer connections ----------
  const createPeer = useCallback(
    (userId, user, media, initiator = false) => {
      const existing = peersRef.current.get(userId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const peer = { pc, pendingCandidates: [], audioSender: null, videoSender: null };
      peersRef.current.set(userId, peer);

      peer.attachLocalTracks = () => {
        pc.getTransceivers().forEach((transceiver) => {
          const kind = transceiver.receiver.track?.kind;
          if (kind === "audio") {
            transceiver.direction = "sendrecv";
            peer.audioSender = transceiver.sender;
            if (audioTrackRef.current) transceiver.sender.replaceTrack(audioTrackRef.current).catch(() => {});
          } else if (kind === "video") {
            transceiver.direction = "sendrecv";
            peer.videoSender = transceiver.sender;
            const outgoingVideo =
              screenTrackRef.current || (!mediaRef.current.cameraOff ? activeCameraTrack() : null);
            if (outgoingVideo) transceiver.sender.replaceTrack(outgoingVideo).catch(() => {});
          }
        });
      };

      if (initiator) {
        pc.addTransceiver("audio", { direction: "sendrecv" });
        pc.addTransceiver("video", { direction: "sendrecv" });
        peer.attachLocalTracks();
      }

      const remoteStream = new MediaStream();
      pc.ontrack = (event) => {
        remoteStream.addTrack(event.track);
        updateParticipant(userId, { stream: new MediaStream(remoteStream.getTracks()) });
      };
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socketRef.current?.emit("meeting:signal", { to: userId, signal: { candidate: event.candidate } });
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") pc.restartIce?.();
      };

      updateParticipant(userId, { user, media: media || DEFAULT_MEDIA });
      return peer;
    },
    [updateParticipant],
  );

  const sendOffer = useCallback(async (userId) => {
    const peer = peersRef.current.get(userId);
    if (!peer) return;
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    socketRef.current?.emit("meeting:signal", { to: userId, signal: { description: peer.pc.localDescription } });
  }, []);

  const handleSignal = useCallback(
    async ({ from, signal }) => {
      const peer = peersRef.current.get(from) || createPeer(from, undefined, undefined, false);
      const { pc } = peer;
      try {
        if (signal.description) {
          await pc.setRemoteDescription(signal.description);
          while (peer.pendingCandidates.length) {
            await pc.addIceCandidate(peer.pendingCandidates.shift()).catch(() => {});
          }
          if (signal.description.type === "offer") {
            peer.attachLocalTracks();
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socketRef.current?.emit("meeting:signal", { to: from, signal: { description: pc.localDescription } });
          }
          tuneOutgoingVideo();
        } else if (signal.candidate) {
          if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate).catch(() => {});
          else peer.pendingCandidates.push(signal.candidate);
        }
      } catch (err) {
        console.error("Meeting signal error:", err);
      }
    },
    [createPeer, tuneOutgoingVideo],
  );

  const teardown = useCallback(() => {
    joinedRef.current = false;
    sfuRoomRef.current?.disconnect();
    sfuRoomRef.current = null;
    sfuModeRef.current = false;
    setTransportMode("mesh");
    peersRef.current.forEach(({ pc }) => pc.close());
    peersRef.current.clear();
    setParticipants({});
    stopLocalMedia();
  }, [stopLocalMedia]);

  const leave = useCallback(() => {
    if (joinedRef.current || phase === "waiting") socketRef.current?.emit("meeting:leave");
    teardown();
    setPhase("idle");
  }, [teardown, phase]);

  const join = useCallback(async () => {
    setPhase("joining");
    setError("");
    try {
      const readySocket = await waitForSocket();
      socketRef.current = readySocket;
      const [iceServers, sfuSession] = await Promise.all([
        dispatch(fetchIceServers()),
        dispatch(fetchMeetingSfuToken(code)),
      ]);
      iceServersRef.current = iceServers;
      const useSfu = Boolean(sfuSession?.mode === "sfu" && sfuSession?.url && sfuSession?.token);
      sfuModeRef.current = useSfu;
      setTransportMode(useSfu ? "sfu" : "mesh");

      readySocket.emit("meeting:join", { code, media: mediaRef.current }, async (reply) => {
        if (!reply?.ok) {
          setError(reply?.error || "Could not join the meeting.");
          setPhase("error");
          return;
        }
        if (reply.waiting) {
          setSelf(reply.you);
          setWaitingRoomEnabled(true);
          setPhase("waiting");
          return;
        }
        joinedRef.current = true;
        setSelf(reply.you);
        setIsHost(Boolean(reply.isHost));
        setWaitingList(reply.waitingList || []);
        setWaitingRoomEnabled(Boolean(reply.meeting?.waitingRoomEnabled));
        setChatMessages(reply.chatLog || []);
        setPolls(reply.polls || []);
        setBreakouts(reply.breakouts || []);
        setStrokes(reply.whiteboard || []);
        setPhase("joined");

        if (useSfu) {
          reply.participants.forEach(({ userId, user, media }) => {
            updateParticipant(userId, { user, media: media || DEFAULT_MEDIA });
          });
          try {
            sfuRoomRef.current = await connectSfuRoom({
              url: sfuSession.url,
              token: sfuSession.token,
              localAudioTrack: audioTrackRef.current,
              localVideoTrack: screenTrackRef.current || activeCameraTrack(),
              onRemoteStream: (userId, stream) => updateParticipant(userId, { stream }),
              onRemoteRemoved: (userId) => removeParticipant(userId),
            });
            return;
          } catch (sfuErr) {
            console.warn("SFU connection failed, falling back to WebRTC mesh:", sfuErr?.message);
            sfuModeRef.current = false;
            setTransportMode("mesh");
          }
        }

        reply.participants.forEach(async ({ userId, user, media }) => {
          createPeer(userId, user, media, true);
          try {
            await sendOffer(userId);
          } catch (err) {
            console.error("offer failed", err);
          }
        });
      });
    } catch (err) {
      setError(err.message || "Could not join the meeting.");
      setPhase("error");
    }
  }, [code, createPeer, sendOffer, dispatch, removeParticipant, updateParticipant]);

  useEffect(() => {
    let cancelled = false;
    waitForSocket()
      .then((ready) => {
        if (cancelled) return;
        socketRef.current = ready;
        setSocket(ready);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!socket) return undefined;

    const onJoined = ({ userId, user, media }) => {
      if (sfuModeRef.current) {
        updateParticipant(userId, { user, media: media || DEFAULT_MEDIA });
      } else {
        createPeer(userId, user, media, false);
      }
    };
    const onLeft = ({ userId }) => removeParticipant(userId);
    const onMedia = ({ userId, ...media }) => updateParticipant(userId, { media });
    const onEnded = (payload) => {
      if (payload?.summary) setEndSummary(payload.summary);
      teardown();
      setPhase("ended");
    };
    const onReplaced = () => {
      teardown();
      setPhase("replaced");
    };
    const onKicked = () => {
      teardown();
      setPhase("kicked");
    };
    const onRejected = () => {
      teardown();
      setPhase("rejected");
    };
    const onAdmitted = () => {
      join();
    };
    const onWaitingUpdated = ({ waiting }) => setWaitingList(waiting || []);
    const onSettingsUpdated = ({ waitingRoomEnabled: enabled }) => {
      if (typeof enabled === "boolean") setWaitingRoomEnabled(enabled);
    };
    const onForceMute = () => {
      if (audioTrackRef.current) audioTrackRef.current.enabled = false;
      publishMedia({ muted: true });
      toast.info("The host muted your microphone.");
    };
    const onChat = (msg) => setChatMessages((prev) => [...prev, msg]);
    const onReaction = (reaction) => {
      setReactions((prev) => [...prev.slice(-12), reaction]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
      }, 2800);
    };
    const onDisconnect = () => {
      if (!joinedRef.current) return;
      teardown();
      setPhase("disconnected");
    };

    socket.on("disconnect", onDisconnect);
    socket.on("meeting:participant-joined", onJoined);
    socket.on("meeting:participant-left", onLeft);
    socket.on("meeting:signal", handleSignal);
    socket.on("meeting:media", onMedia);
    socket.on("meeting:ended", onEnded);
    socket.on("meeting:replaced", onReplaced);
    socket.on("meeting:kicked", onKicked);
    socket.on("meeting:rejected", onRejected);
    socket.on("meeting:admitted", onAdmitted);
    socket.on("meeting:waiting-updated", onWaitingUpdated);
    socket.on("meeting:settings-updated", onSettingsUpdated);
    socket.on("meeting:force-mute", onForceMute);
    socket.on("meeting:chat", onChat);
    socket.on("meeting:reaction", onReaction);
    const onStroke = (stroke) => setStrokes((prev) => [...prev.slice(-499), stroke]);
    const onBoardClear = () => setStrokes([]);
    const onPolls = ({ polls: next }) => setPolls(next || []);
    const onBreakouts = ({ breakouts: next }) => setBreakouts(next || []);
    socket.on("meeting:board-stroke", onStroke);
    socket.on("meeting:board-clear", onBoardClear);
    socket.on("meeting:polls", onPolls);
    socket.on("meeting:breakouts", onBreakouts);

    return () => {
      socket.off("disconnect", onDisconnect);
      socket.off("meeting:participant-joined", onJoined);
      socket.off("meeting:participant-left", onLeft);
      socket.off("meeting:signal", handleSignal);
      socket.off("meeting:media", onMedia);
      socket.off("meeting:ended", onEnded);
      socket.off("meeting:replaced", onReplaced);
      socket.off("meeting:kicked", onKicked);
      socket.off("meeting:rejected", onRejected);
      socket.off("meeting:admitted", onAdmitted);
      socket.off("meeting:waiting-updated", onWaitingUpdated);
      socket.off("meeting:settings-updated", onSettingsUpdated);
      socket.off("meeting:force-mute", onForceMute);
      socket.off("meeting:chat", onChat);
      socket.off("meeting:reaction", onReaction);
      socket.off("meeting:board-stroke", onStroke);
      socket.off("meeting:board-clear", onBoardClear);
      socket.off("meeting:polls", onPolls);
      socket.off("meeting:breakouts", onBreakouts);
    };
  }, [socket, createPeer, handleSignal, join, publishMedia, removeParticipant, teardown, updateParticipant]);

  useEffect(() => {
    const peers = peersRef.current;
    const onUnload = () => {
      if (joinedRef.current) socketRef.current?.emit("meeting:leave");
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      if (joinedRef.current) socketRef.current?.emit("meeting:leave");
      peers.forEach(({ pc }) => pc.close());
      peers.clear();
      joinedRef.current = false;
      blurStopRef.current?.();
      [audioTrackRef, cameraTrackRef, screenTrackRef].forEach((ref) => ref.current?.stop());
    };
  }, []);

  return {
    phase,
    endSummary,
    error,
    setError,
    participants,
    waitingList,
    waitingRoomEnabled,
    chatMessages,
    reactions,
    self,
    isHost,
    localMedia,
    previewStream,
    hasCamera,
    hasMic,
    blurEnabled,
    backgroundMode,
    applyBackgroundMode,
    applyCustomBackground,
    recording,
    recordingSeconds,
    startLocalMedia,
    stopLocalMedia,
    join,
    leave,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    toggleBackgroundBlur,
    toggleRaiseHand,
    sendChat,
    sendReaction,
    polls,
    createMeetingPoll,
    voteMeetingPoll,
    breakouts,
    createBreakouts,
    joinBreakout,
    closeBreakouts,
    toggleWaitingRoom,
    admitGuest,
    rejectGuest,
    muteAll,
    muteParticipant,
    kickParticipant,
    toggleRecording,
    selectedDevices,
    switchMic,
    switchCamera,
    strokes,
    addStroke,
    clearBoard,
    getPeerConnections,
    transportMode,
  };
}
