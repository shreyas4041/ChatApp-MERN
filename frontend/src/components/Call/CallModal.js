import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  ArrowLeftRight,
  CircleDot,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Pause,
  Phone,
  PhoneOff,
  PictureInPicture2,
  Play,
  ScreenShare,
  SlidersHorizontal,
  Sparkles,
  Square,
  UserPlus,
  Video,
  VideoOff,
} from "lucide-react";
import { toast } from "react-toastify";
import { Avatar, Button, Spinner, cn } from "../ui";
import AddToCallModal from "./AddToCallModal";
import DevicePickerModal from "./DevicePickerModal";
import useCallEngine from "../../hooks/useCallEngine";
import useNetworkQuality from "../../hooks/useNetworkQuality";
import NetworkWarning from "./NetworkWarning";
import { useHoldChime } from "../../utils/holdChime";
import { clearCallStateAction, initiateCallAction } from "../../redux/actions/callActions";
import callerRinging from "../../assets/sounds/caller_ringing.mp3";
import incomingRinging from "../../assets/sounds/incoming_ringing.mp3";
import callEndedSound from "../../assets/sounds/call_ended.mp3";
import { useTranslation } from "../../i18n";

const nameOf = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || "Unknown";

const formatDuration = (seconds) => {
  const h = Math.floor(seconds / 3600);
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return h ? `${h}:${m}:${s}` : `${m}:${s}`;
};

// Attaches a MediaStream to <video>/<audio> (React has no srcObject prop).
const MediaTag = ({ as: Tag = "video", stream, sinkId, ...props }) => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream || null;
    if (stream) el.play?.().catch(() => {});
  }, [stream]);
  useEffect(() => {
    const el = ref.current;
    if (el && sinkId && typeof el.setSinkId === "function") {
      el.setSinkId(sinkId).catch(() => {});
    }
  }, [sinkId, stream]);
  return <Tag ref={ref} autoPlay playsInline {...props} />;
};

// Plays a sound while `playing` is true (browsers may block it until the
// user has interacted with the page; that is fine).
const useSound = (src, playing, { loop = true } = {}) => {
  useEffect(() => {
    if (!playing) return undefined;
    const audio = new Audio(src);
    audio.loop = loop;
    audio.play().catch(() => {});
    return () => {
      if (loop) audio.pause();
    };
  }, [src, playing, loop]);
};

const ControlButton = ({ label, onClick, disabled, active, tone, large, children }) => (
  <div className="flex flex-col items-center gap-1.5">
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "grid place-items-center rounded-full text-white transition active:scale-95 disabled:opacity-40",
        large ? "h-16 w-16" : "h-14 w-14",
        tone === "danger"
          ? "bg-red-500 hover:bg-red-600"
          : tone === "accept"
            ? "bg-emerald-500 hover:bg-emerald-600"
            : active
              ? "bg-white text-black hover:bg-white/90"
              : "bg-white/15 hover:bg-white/25",
      )}
    >
      {children}
    </button>
    <span className="text-[11px] font-medium text-white/70">{label}</span>
  </div>
);

const END_TITLES = {
  ended: "call.ended",
  rejected: "call.declined",
  busy: "call.lineBusy",
  offline: "call.unavailable",
  timeout: "call.noAnswer",
  connection_lost: "call.connectionLost",
  connect_timeout: "call.couldNotConnect",
  error: "call.failed",
};

// Shown after a call finishes, with a one-tap "Call again".
const CallEndCard = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const endInfo = useSelector((state) => state.call.endInfo);
  const currentUser = useSelector((state) => state.auth.user);

  useSound(callEndedSound, Boolean(endInfo), { loop: false });

  // A normal goodbye closes itself.
  useEffect(() => {
    if (endInfo?.type !== "ended") return undefined;
    const id = setTimeout(() => dispatch(clearCallStateAction()), 2500);
    return () => clearTimeout(id);
  }, [endInfo, dispatch]);

  if (!endInfo) return null;

  const callAgain = () => {
    const { peer, callType } = endInfo;
    dispatch(clearCallStateAction());
    dispatch(initiateCallAction(peer, currentUser, callType));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("call.finished")}
      className="fixed inset-0 z-[1500] grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-sm animate-pop rounded-3xl border border-white/10 bg-[#141416] p-7 text-center text-white shadow-float">
        <div className="mx-auto mb-4 w-fit">
          <Avatar src={endInfo.peer?.avatar} name={nameOf(endInfo.peer)} size={72} />
        </div>
        <h2 className="mb-1 text-xl font-semibold">{t(END_TITLES[endInfo.type] || "call.ended")}</h2>
        <p className="mb-6 text-sm text-white/70">{endInfo.message}</p>
        <div className="flex gap-3">
          <Button
            variant="ghost"
            size="lg"
            className="flex-1 !bg-white/10 !text-white hover:!bg-white/20"
            onClick={() => dispatch(clearCallStateAction())}
          >
            {t("call.close")}
          </Button>
          {endInfo.peer?._id && (
            <Button
              size="lg"
              className="flex-1"
              startIcon={endInfo.callType === "video" ? <Video size={17} /> : <Phone size={17} />}
              onClick={callAgain}
            >
              {t("call.again")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

const CallModal = () => {
  const { t } = useTranslation();
  const engine = useCallEngine();
  const { call, active, peer, currentUser, status, duration, notice, media } = engine;
  const { localStream, remoteStream } = engine;
  const [minimized, setMinimized] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [speakerId, setSpeakerId] = useState("");

  const incoming = active && call.isReceivingCall;
  const peerMedia = call.peerMedia;
  const peerName = nameOf(peer);
  const heldPeer = call.heldCall
    ? call.heldCall.caller?._id === currentUser?._id
      ? call.heldCall.callee
      : call.heldCall.caller
    : null;
  const holdLabel = call.onHold
    ? t("call.onHold")
    : call.peerOnHold
      ? t("call.peerHeld", { name: peerName })
      : null;

  useSound(incomingRinging, incoming);
  useSound(callerRinging, active && call.isMakingCall && status === "ringing");
  useHoldChime(active && Boolean(call.onHold || call.peerOnHold));
  const network = useNetworkQuality(active && Boolean(call.isCallInProgress), engine.getPeerConnections, {
    kind: "call",
    refId: call.callId,
  });

  // Every new call opens full screen.
  useEffect(() => {
    setMinimized(false);
  }, [call.attemptId]);

  if (!active) return <CallEndCard />;

  const remoteVideoVisible =
    call.isCallInProgress &&
    Boolean(remoteStream?.getVideoTracks().length) &&
    (!peerMedia.cameraOff || peerMedia.sharingScreen);

  const statusText = incoming
    ? t("call.incomingKind", { kind: t(call.callType === "video" ? "calls.kindVideo" : "calls.kindVoice") })
    : {
        idle: t("call.calling"),
        preparing: t("call.gettingMic"),
        ringing: t("call.ringing"),
        connecting: t("call.connecting"),
        connected: t("call.connected"),
        reconnecting: t("call.reconnecting"),
      }[status];

  const sharingLabel = media.sharingScreen
    ? t("call.youSharing")
    : peerMedia.sharingScreen
      ? t("call.peerSharing", { name: peerName })
      : null;

  // Remote sound lives in one element that survives minimising.
  const remoteAudio = (
    <MediaTag
      as="audio"
      stream={remoteStream}
      sinkId={speakerId}
      muted={Boolean(call.onHold || call.peerOnHold)}
    />
  );

  // ----- Minimised: a floating card so the chat stays usable -----
  if (minimized) {
    return (
      <>
        {remoteAudio}
        <div
          role="dialog"
          aria-label={t("call.ongoing")}
          className="fixed bottom-24 right-3 z-[1450] w-64 overflow-hidden rounded-2xl border border-white/10 bg-[#141416] text-white shadow-float md:bottom-5 md:right-5"
        >
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label={t("call.return")}
            className="relative grid h-32 w-full place-items-center bg-black"
          >
            {remoteVideoVisible ? (
              <MediaTag stream={remoteStream} muted className="h-full w-full object-contain" />
            ) : (
              <Avatar src={peer?.avatar} name={peerName} size={56} />
            )}
            <Maximize2 size={16} className="absolute right-2 top-2 text-white/80" />
          </button>
          <div className="flex items-center gap-2 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{peerName}</p>
              <p className="text-xs text-white/60">
                {status === "connected" ? formatDuration(duration) : statusText}
              </p>
            </div>
            <button
              type="button"
              onClick={engine.toggleMute}
              aria-label={media.muted ? t("call.unmute") : t("call.mute")}
              className={cn("grid h-9 w-9 place-items-center rounded-full", media.muted ? "bg-white text-black" : "bg-white/15")}
            >
              {media.muted ? <MicOff size={17} /> : <Mic size={17} />}
            </button>
            <button
              type="button"
              onClick={engine.hangUp}
              aria-label={t("call.end")}
              className="grid h-9 w-9 place-items-center rounded-full bg-red-500"
            >
              <PhoneOff size={17} />
            </button>
          </div>
        </div>
      </>
    );
  }

  // ----- Full screen -----
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("call.label")}
      className="fixed inset-0 z-[1500] flex flex-col items-center justify-center overflow-hidden bg-[#08080a] text-white"
    >
      {remoteAudio}
      <div className="pointer-events-none absolute inset-x-0 top-20 z-30 flex justify-center px-3">
        <NetworkWarning state={network} />
      </div>

      {remoteVideoVisible ? (
        <MediaTag
          stream={remoteStream}
          muted
          className="call-remote-video absolute inset-0 h-full w-full bg-black object-contain"
        />
      ) : (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/3 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/20 blur-3xl"
          />
          <div className="relative z-10 flex flex-col items-center px-6 text-center">
            <div className="relative mb-6">
              {(incoming || status === "ringing") && (
                <>
                  <span className="absolute inset-0 animate-ring rounded-full bg-accent/40" />
                  <span className="absolute inset-0 animate-ring rounded-full bg-accent/30 [animation-delay:0.6s]" />
                </>
              )}
              <Avatar src={peer?.avatar} name={peerName} size={150} className="relative" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight">{peerName}</h2>
            <p className="mt-2 flex items-center gap-2 text-base text-white/70">
              {["preparing", "connecting", "reconnecting"].includes(status) && !incoming && <Spinner size={16} />}
              {statusText}
            </p>
            {status === "connected" && (
              <p className="mt-3 rounded-full bg-white/10 px-3 py-1 font-mono text-sm tabular-nums">
                {formatDuration(duration)}
              </p>
            )}
            {call.isCallInProgress && peerMedia.muted && (
              <p className="mt-3 flex items-center gap-1.5 text-sm text-white/60">
                <MicOff size={14} /> {peerName} {t("call.isMuted")}
              </p>
            )}
          </div>
        </>
      )}

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 px-3 pt-[max(12px,env(safe-area-inset-top))]">
        {!incoming ? (
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label={t("call.minimiseCall")}
            title={t("call.minimise")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/40 hover:bg-black/60"
          >
            <Minimize2 size={18} />
          </button>
        ) : (
          <span className="w-10" />
        )}

        <div className="flex min-w-0 flex-col items-center gap-2">
          {sharingLabel && (
            <div className="flex max-w-full items-center gap-2.5 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-on-accent shadow-float">
              <ScreenShare size={16} className="shrink-0" />
              <span className="truncate">{sharingLabel}</span>
              {media.sharingScreen && (
                <button
                  type="button"
                  onClick={engine.toggleScreenShare}
                  className="shrink-0 rounded-full bg-on-accent/20 px-2.5 py-0.5 text-xs font-bold hover:bg-on-accent/30"
                >
                  {t("call.stop")}
                </button>
              )}
            </div>
          )}
          {remoteVideoVisible && !sharingLabel && (
            <div className="flex items-center gap-2.5 rounded-full bg-black/50 px-4 py-1.5 text-sm">
              <span className="truncate font-semibold">{peerName}</span>
              {peerMedia.muted && <MicOff size={14} className="text-red-400" />}
              <span className="font-mono text-xs tabular-nums text-white/80">
                {status === "connected" ? formatDuration(duration) : statusText}
              </span>
            </div>
          )}
          {status === "reconnecting" && remoteVideoVisible && (
            <div className="rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold text-black">{t("call.reconnecting")}</div>
          )}
          {engine.recording && (
            <div className="flex items-center gap-1.5 rounded-full bg-red-600/90 px-3 py-1 font-mono text-xs font-semibold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              REC {formatDuration(engine.recordingSeconds)}
            </div>
          )}
          {holdLabel && (
            <div className="flex items-center gap-2 rounded-full bg-amber-500 px-3.5 py-1 text-xs font-bold text-black shadow-float">
              <Pause size={13} />
              <span>{holdLabel}</span>
              {call.onHold && (
                <button
                  type="button"
                  onClick={engine.toggleHold}
                  className="rounded-full bg-black/15 px-2 py-0.5 text-[11px] font-bold hover:bg-black/25"
                >
                  {t("call.resume")}
                </button>
              )}
            </div>
          )}
          {heldPeer && (
            <div className="flex items-center gap-2.5 rounded-full border border-white/20 bg-black/70 px-3.5 py-1.5 text-xs backdrop-blur">
              <Pause size={13} className="text-amber-400" />
              <span className="max-w-[140px] truncate">{t("call.heldLabel")} {nameOf(heldPeer)}</span>
              <button
                type="button"
                onClick={engine.swapHeldCall}
                className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 font-semibold text-on-accent hover:brightness-110"
              >
                <ArrowLeftRight size={11} /> {t("call.swap")}
              </button>
            </div>
          )}
          {call.waitingCall && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent/40 bg-[#15151a]/95 px-4 py-2.5 shadow-float backdrop-blur">
              <Avatar
                src={call.waitingCall.from?.avatar}
                name={nameOf(call.waitingCall.from)}
                size={34}
              />
              <div className="text-left">
                <p className="text-xs font-semibold text-white">
                  {nameOf(call.waitingCall.from)} {t("call.isCalling")}
                </p>
                <p className="text-[11px] text-white/60">
                  {t("calls.incomingKind", {
                    kind: t(call.waitingCall.callType === "video" ? "calls.kindVideo" : "calls.kindVoice"),
                  })}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={engine.declineWaitingCall}
                  className="rounded-full bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/35"
                >
                  {t("call.decline")}
                </button>
                <button
                  type="button"
                  onClick={engine.acceptWaitingCall}
                  className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-600"
                >
                  {t("call.holdAnswer")}
                </button>
              </div>
            </div>
          )}
          {notice && <div className="rounded-full bg-black/60 px-3 py-1 text-center text-xs">{notice}</div>}
        </div>

        <span className="w-10 shrink-0" />
      </div>

      {/* My own camera / shared screen */}
      {!incoming && localStream && (
        <MediaTag
          stream={localStream}
          muted
          className={cn(
            "absolute bottom-40 right-4 z-20 h-36 w-28 rounded-2xl border border-white/20 bg-black shadow-float sm:h-40 sm:w-52",
            media.sharingScreen ? "object-contain" : "-scale-x-100 object-cover",
          )}
        />
      )}
      {!incoming && !localStream && call.isCallInProgress && (
        <div className="absolute bottom-40 right-4 z-20 flex h-28 w-24 flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 backdrop-blur">
          <Avatar src={currentUser?.avatar} name={currentUser?.username} size={40} />
          <span className="text-xs font-medium">{t("call.you")}</span>
        </div>
      )}

      {/* Controls */}
      <div className="absolute inset-x-0 bottom-0 z-30 flex flex-wrap items-end justify-center gap-5 bg-gradient-to-t from-black/75 to-transparent px-4 pb-[max(28px,env(safe-area-inset-bottom))] pt-16 sm:gap-7">
        {incoming ? (
          <>
            <ControlButton label={t("call.decline")} onClick={engine.hangUp} tone="danger" large>
              <PhoneOff size={28} />
            </ControlButton>
            <ControlButton label={t("call.accept")} onClick={engine.accept} tone="accept" large>
              {call.callType === "video" ? <Video size={28} /> : <Phone size={28} />}
            </ControlButton>
          </>
        ) : (
          <>
            <ControlButton
              label={media.muted ? t("call.unmute") : t("call.mute")}
              onClick={engine.toggleMute}
              disabled={!engine.hasMic}
              active={media.muted}
            >
              {media.muted ? <MicOff size={24} /> : <Mic size={24} />}
            </ControlButton>
            <ControlButton
              label={media.cameraOff ? t("call.startVideo") : t("call.stopVideo")}
              onClick={engine.toggleCamera}
              disabled={status === "preparing" || status === "idle"}
              active={media.cameraOff}
            >
              {media.cameraOff ? <VideoOff size={24} /> : <Video size={24} />}
            </ControlButton>
            <ControlButton
              label={media.sharingScreen ? t("call.stopSharing") : t("call.shareScreen")}
              onClick={engine.toggleScreenShare}
              disabled={!call.isCallInProgress}
              active={media.sharingScreen}
            >
              {media.sharingScreen ? <MonitorOff size={24} /> : <Monitor size={24} />}
            </ControlButton>
            {remoteVideoVisible && typeof document !== "undefined" && document.pictureInPictureEnabled && (
              <ControlButton
                label="PiP"
                onClick={() => {
                  const vid = document.querySelector(".call-remote-video");
                  if (!vid) return;
                  if (document.pictureInPictureElement) {
                    document.exitPictureInPicture().catch(() => {});
                  } else {
                    vid.requestPictureInPicture?.().catch(() => {});
                  }
                }}
              >
                <PictureInPicture2 size={22} />
              </ControlButton>
            )}
            <ControlButton
              label={engine.blurEnabled ? t("call.blurOff") : t("call.blurBg")}
              onClick={engine.toggleBackgroundBlur}
              disabled={media.cameraOff}
              active={engine.blurEnabled}
            >
              <Sparkles size={22} />
            </ControlButton>
            <ControlButton
              label={engine.recording ? t("call.stopRec") : t("call.record")}
              onClick={engine.toggleRecording}
              disabled={!call.isCallInProgress}
              active={engine.recording}
            >
              {engine.recording ? <Square size={20} /> : <CircleDot size={22} />}
            </ControlButton>
            <ControlButton
              label={call.onHold ? t("call.resume") : t("call.hold")}
              onClick={engine.toggleHold}
              disabled={!call.isCallInProgress}
              active={call.onHold}
            >
              {call.onHold ? <Play size={22} /> : <Pause size={22} />}
            </ControlButton>
            {call.heldCall && (
              <ControlButton label={t("call.swap")} onClick={engine.swapHeldCall}>
                <ArrowLeftRight size={22} />
              </ControlButton>
            )}
            <ControlButton
              label={t("call.add")}
              onClick={() => setAddOpen(true)}
              disabled={!call.isCallInProgress}
            >
              <UserPlus size={22} />
            </ControlButton>
            <ControlButton
              label={t("call.devices")}
              onClick={() => setDevicesOpen(true)}
            >
              <SlidersHorizontal size={20} />
            </ControlButton>
            <ControlButton label={t("call.end")} onClick={engine.hangUp} tone="danger" large>
              <PhoneOff size={28} />
            </ControlButton>
          </>
        )}
      </div>

      <AddToCallModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        peerId={peer?._id}
        onConfirm={async (ids) => {
          try {
            await engine.escalateToGroupCall(ids);
          } catch (err) {
            toast.error(err?.response?.data?.message || t("call.addFailed"));
          }
        }}
      />
      <DevicePickerModal
        open={devicesOpen}
        onClose={() => setDevicesOpen(false)}
        selectedDevices={{ ...engine.selectedDevices, audioOutput: speakerId }}
        onSelectMic={engine.switchMic}
        onSelectCamera={engine.switchCamera}
        onSelectSpeaker={setSpeakerId}
      />
    </div>
  );
};

export default CallModal;
