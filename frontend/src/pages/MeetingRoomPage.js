import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  CircleDot,
  Copy,
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PenLine,
  PhoneOff,
  PictureInPicture2,
  ScreenShare,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Square,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import useMeetingRoom from "../hooks/useMeetingRoom";
import { BACKGROUND_PRESETS } from "../utils/backgroundBlur";
import useActiveSpeaker from "../hooks/useActiveSpeaker";
import { endMeeting, fetchMeetingSfuToken, getMeetingByCode } from "../redux/actions/meetingActions";
import { Alert, Avatar, Button, Chip, Drawer, Popover, Spinner, cn } from "../components/ui";
import DevicePickerModal from "../components/Call/DevicePickerModal";
import NetworkWarning from "../components/Call/NetworkWarning";
import MeetingNotice from "../components/Meeting/MeetingNotice";
import MeetingSidebar from "../components/Meeting/MeetingSidebar";
import Whiteboard from "../components/Meeting/Whiteboard";
import useNetworkQuality from "../hooks/useNetworkQuality";
import { useTranslation } from "../i18n";

const MEETING_REACTIONS = ["👍", "❤️", "😂", "👏", "🎉", "😮"];

const meetingLink = (code) => `${window.location.origin}/meet/${code}`;

const copyLink = async (code, t) => {
  try {
    await navigator.clipboard.writeText(meetingLink(code));
    toast.success(t("meet.linkCopied"));
  } catch {
    toast.info(meetingLink(code));
  }
};

const nameOf = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || "Guest";

const formatClock = (seconds) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

const VideoTile = ({ stream, user, media, isSelf, isSpeaking, sinkId, fit = "cover", className }) => {
  const { t } = useTranslation();
  const videoRef = useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (el && el.srcObject !== stream) el.srcObject = stream || null;
  }, [stream]);

  useEffect(() => {
    const el = videoRef.current;
    if (!isSelf && el && sinkId && typeof el.setSinkId === "function") {
      el.setSinkId(sinkId).catch(() => { });
    }
  }, [isSelf, sinkId, stream]);

  const hasVideoTrack = Boolean(stream?.getVideoTracks().length);
  const showVideo = hasVideoTrack && (media.sharingScreen || !media.cameraOff);

  return (
    <div
      className={cn(
        "relative grid min-h-0 place-items-center overflow-hidden rounded-2xl bg-elevated ring-1 ring-line transition-shadow duration-200",
        isSpeaking && "ring-2 ring-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.22)]",
        media.handRaised && "ring-2 ring-warn",
        className,
      )}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isSelf}
        className={cn(
          "h-full w-full bg-black",
          fit === "contain" ? "object-contain" : "object-cover",
          isSelf && !media.sharingScreen && "-scale-x-100",
          !showVideo && "hidden",
        )}
      />
      {!showVideo && (
        <Avatar src={user?.avatar} name={nameOf(user)} size={88} className="my-6" />
      )}

      {media.handRaised && (
        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-warn px-2.5 py-1 text-xs font-bold text-black shadow">
          <Hand size={13} /> {t("room.hand")}
        </span>
      )}

      {isSpeaking && (
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[11px] font-bold text-white shadow">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> {t("room.speaking")}
        </span>
      )}

      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        <span className="max-w-[75%] truncate rounded-lg bg-black/55 px-2 py-1 text-xs font-medium text-white backdrop-blur">
          {isSelf ? t("room.you") : nameOf(user)}
        </span>
        <span className="flex items-center gap-1">
          {media.sharingScreen && (
            <span className="grid h-6 w-6 place-items-center rounded-full bg-accent text-on-accent" title={t("room.sharing")}>
              <ScreenShare size={13} />
            </span>
          )}
          {media.muted && (
            <span className="grid h-6 w-6 place-items-center rounded-full bg-danger text-white" title={t("room.muted")}>
              <MicOff size={13} />
            </span>
          )}
        </span>
      </div>
    </div>
  );
};

const ControlButton = ({ label, onClick, active, danger, disabled, children, wide }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    title={label}
    className={cn(
      "grid h-12 shrink-0 place-items-center rounded-full transition active:scale-95 disabled:opacity-40",
      wide ? "px-5" : "w-12",
      danger
        ? "bg-danger text-white hover:brightness-110"
        : active
          ? "bg-ink text-canvas hover:opacity-90"
          : "bg-elevated text-ink hover:bg-line",
    )}
  >
    {children}
  </button>
);

const useElapsed = (running) => {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return formatClock(seconds);
};

const MeetingRoomPage = () => {
  const { t } = useTranslation();
  const { code: rawCode } = useParams();
  const [searchParams] = useSearchParams();
  const autoJoin = searchParams.get("autoJoin") === "1";
  const code = (rawCode || "").toLowerCase();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentUser = useSelector((state) => state.auth.user);

  const room = useMeetingRoom(code);
  const { phase, participants, localMedia, previewStream } = room;

  const [meeting, setMeeting] = useState(null);
  const [lookupError, setLookupError] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState("people");
  const [reactionAnchor, setReactionAnchor] = useState(null);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [speakerId, setSpeakerId] = useState("");
  const elapsed = useElapsed(phase === "joined");
  const [boardOpen, setBoardOpen] = useState(false);
  const [seenStrokes, setSeenStrokes] = useState(0);
  const network = useNetworkQuality(phase === "joined", room.getPeerConnections, { kind: "meeting", refId: code });
  const strokeCount = room.strokes.length;

  // A dot on the button means someone drew while the board was closed.
  useEffect(() => {
    if (boardOpen || !strokeCount) setSeenStrokes(strokeCount);
  }, [boardOpen, strokeCount]);

  useEffect(() => {
    let cancelled = false;
    dispatch(getMeetingByCode(code)).then(async ({ meeting: found, error }) => {
      if (cancelled) return;
      if (error) return setLookupError(error);
      if (["ended", "cancelled"].includes(found.status)) {
        return setLookupError(
          found.status === "cancelled" ? t("room.wasCancelled") : t("room.hasEnded"),
        );
      }
      setMeeting(found);
      dispatch(fetchMeetingSfuToken(code)).then((data) => {
        if (!cancelled && data) setSfuInfo(data);
      });
      await room.startLocalMedia({ video: !found.isHuddle });
      if (!cancelled && autoJoin) {
        room.join();
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, dispatch]);

  const handleLeave = useCallback(() => {
    room.leave();
    navigate("/meetings");
  }, [navigate, room]);

  const handleEndForAll = async () => {
    if (!window.confirm(t("room.confirmEnd"))) return;
    await dispatch(endMeeting(code));
    navigate("/meetings");
  };

  const [sfuInfo, setSfuInfo] = useState(null);
  const [pttEnabled, setPttEnabled] = useState(false);

  useEffect(() => {
    if (!pttEnabled) return undefined;
    const isInput = (el) => ["INPUT", "TEXTAREA", "SELECT"].includes(el?.tagName) || el?.isContentEditable;
    const onKeyDown = (e) => {
      if (e.code === "Space" && !e.repeat && !isInput(e.target)) {
        e.preventDefault();
        if (localMedia.muted) room.toggleMute();
      }
    };
    const onKeyUp = (e) => {
      if (e.code === "Space" && !isInput(e.target)) {
        e.preventDefault();
        if (!localMedia.muted) room.toggleMute();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [pttEnabled, localMedia.muted, room]);

  const tiles = useMemo(() => {
    const me = {
      id: "me",
      isSelf: true,
      user: room.self || currentUser,
      media: localMedia,
      stream: previewStream,
    };
    const others = Object.entries(participants).map(([id, p]) => ({
      id,
      isSelf: false,
      user: p.user,
      media: p.media || { muted: false, cameraOff: true, sharingScreen: false, handRaised: false },
      stream: p.stream,
    }));
    return [me, ...others];
  }, [participants, localMedia, previewStream, room.self, currentUser]);

  const sharer = tiles.find((t) => t.media.sharingScreen);
  const count = tiles.length;
  const speakerStreams = useMemo(
    () =>
      Object.fromEntries(
        tiles.map((t) => [t.id, t.media?.muted ? null : t.stream]),
      ),
    [tiles],
  );
  const activeSpeakerId = useActiveSpeaker(speakerStreams);

  const renderNotice = (title, text, tone, summary = null) => (
    <MeetingNotice
      title={title}
      text={text}
      tone={tone}
      summary={summary}
      backLabel={t("room.back")}
      onBack={() => navigate("/meetings")}
    />
  );

  if (lookupError) return renderNotice(t("room.cantOpen"), lookupError, "error");
  if (phase === "ended") {
    return renderNotice(
      t("room.endedTitle"),
      "The host ended this meeting for everyone.",
      undefined,
      room.endSummary,
    );
  }
  if (phase === "kicked") return renderNotice(t("room.removed"), "The host removed you from this meeting.", "error");
  if (phase === "rejected") return renderNotice(t("room.declined"), "The host declined your request to join.", "error");
  if (phase === "disconnected")
    return renderNotice(t("room.connectionLost"), "You were disconnected from the meeting. Rejoin to continue.", "error");
  if (phase === "replaced")
    return renderNotice(t("room.otherTab"), "This meeting is now open in your other window or device.");

  if (!meeting) {
    return (
      <div className="app-viewport grid place-items-center bg-canvas text-accent">
        <Spinner size={34} />
      </div>
    );
  }

  if (phase === "waiting") {
    return (
      <div className="app-viewport grid place-items-center bg-canvas p-6">
        <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-soft">
          <Spinner size={36} className="mx-auto mb-4 text-accent" />
          <h1 className="text-xl font-bold text-ink">{t("room.waitingTitle")}</h1>
          <p className="mt-2 text-sm text-muted">
            {t("room.waitingText", { title: meeting.title })}
          </p>
          <Button variant="outline" fullWidth className="mt-6" onClick={handleLeave}>
            {t("room.leaveWaiting")}
          </Button>
        </div>
      </div>
    );
  }

  // ----- Lobby -----
  if (phase === "idle" || phase === "joining" || phase === "error") {
    return (
      <div className="app-viewport overflow-y-auto bg-canvas">
        <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-8 px-4 py-6 md:flex-row md:items-center md:gap-12">
          <div className="w-full md:w-3/5">
            <VideoTile
              stream={previewStream}
              user={currentUser}
              media={localMedia}
              isSelf
              className="aspect-video w-full"
            />
            <div className="mt-4 flex justify-center gap-3">
              <ControlButton
                label={localMedia.muted ? t("room.micOn") : t("room.micOff")}
                onClick={room.toggleMute}
                disabled={!room.hasMic}
                active={localMedia.muted}
              >
                {localMedia.muted ? <MicOff size={21} /> : <Mic size={21} />}
              </ControlButton>
              <ControlButton
                label={localMedia.cameraOff ? t("room.camOn") : t("room.camOff")}
                onClick={room.toggleCamera}
                disabled={!room.hasCamera}
                active={localMedia.cameraOff}
              >
                {localMedia.cameraOff ? <VideoOff size={21} /> : <Video size={21} />}
              </ControlButton>
              <ControlButton
                label={room.blurEnabled ? t("room.blurOff") : t("room.blurOn")}
                onClick={room.toggleBackgroundBlur}
                disabled={!room.hasCamera || localMedia.cameraOff}
                active={room.blurEnabled}
              >
                <Sparkles size={20} />
              </ControlButton>
            </div>
            {!room.hasCamera && !room.hasMic && (
              <p className="mt-3 text-center text-sm text-muted">
                {t("room.noDevices")}
              </p>
            )}
          </div>

          <div className="w-full md:w-2/5">
            <button
              onClick={() => navigate("/meetings")}
              className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
            >
              <ArrowLeft size={16} /> {t("room.meetings")}
            </button>
            <h1 className="mb-1 text-3xl font-extrabold tracking-tight text-ink">{meeting.title}</h1>
            <p className="mb-1 text-sm text-muted">{t("room.hostedBy")} {nameOf(meeting.host)}</p>
            {meeting.scheduledFor && (
              <p className="mb-1 text-sm text-muted">
                {t("room.scheduledFor")} {new Date(meeting.scheduledFor).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
              </p>
            )}
            <p className="mb-6 text-sm text-muted">
              {meeting.participantCount > 0
                ? t("room.peopleHere", { count: meeting.participantCount })
                : t("room.nobody")}
            </p>

            {(room.error || phase === "error") && <Alert className="mb-4">{room.error || t("room.couldNotJoin")}</Alert>}

            <Button size="lg" fullWidth loading={phase === "joining"} onClick={room.join}>
              {t("room.joinNow")}
            </Button>
            <button
              onClick={() => copyLink(code, t)}
              className="mx-auto mt-4 flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
            >
              <Copy size={14} /> {t("room.copyMeetingLink")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ----- In the meeting -----
  // Up to six people always fit on screen. Bigger rooms get more columns and
  // scroll, so tiles never shrink to slivers.
  const gridCols =
    count === 1
      ? "auto-rows-fr grid-cols-1"
      : count === 2
        ? "auto-rows-fr grid-cols-1 sm:grid-cols-2"
        : count <= 4
          ? "auto-rows-fr grid-cols-2"
          : count <= 6
            ? "auto-rows-fr grid-cols-2 md:grid-cols-3"
            : count <= 12
              ? "auto-rows-[minmax(10rem,1fr)] grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
              : "auto-rows-[minmax(10rem,1fr)] grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

  // With the whiteboard or a shared screen up, everyone else goes to the side.
  const others = boardOpen ? tiles : sharer ? tiles.filter((t) => t.id !== sharer.id) : [];

  const sideDrawer = (
    <MeetingSidebar
      panelTab={panelTab}
      setPanelTab={setPanelTab}
      onClose={() => setPanelOpen(false)}
      count={count}
      room={room}
      meeting={meeting}
      tiles={tiles}
      code={code}
      onCopyInvite={copyLink}
      t={t}
    />
  );

  return (
    <div className="app-viewport relative flex flex-col overflow-hidden bg-canvas">
      {/* Floating live reactions */}
      {room.reactions.length > 0 && (
        <div className="pointer-events-none fixed bottom-24 left-6 z-40 flex flex-col gap-1.5">
          {room.reactions.map((r) => (
            <div
              key={r.id}
              className="animate-fade-up inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-sm shadow-soft backdrop-blur"
            >
              <span className="text-lg">{r.emoji}</span>
              <span className="text-xs font-semibold text-ink">@{r.user?.username}</span>
            </div>
          ))}
        </div>
      )}

      {/* Header */}
      <header className="safe-top flex shrink-0 items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate text-[15px] font-semibold text-ink">{meeting.title}</h1>
          <p className="flex items-center gap-2 text-xs text-muted">
            <span className="font-mono tabular-nums">{elapsed}</span>
            <span>·</span>
            <button onClick={() => copyLink(code, t)} className="inline-flex items-center gap-1 hover:text-ink">
              {code} <Copy size={11} />
            </button>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {room.recording && (
            <Chip className="bg-danger/15 text-danger">
              <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-danger" />
              REC {formatClock(room.recordingSeconds)}
            </Chip>
          )}
          {room.isHost && room.waitingList.length > 0 && (
            <Button
              size="sm"
              variant="soft"
              onClick={() => {
                setPanelTab("people");
                setPanelOpen(true);
              }}
            >
              {room.waitingList.length} {t("room.waiting")}
            </Button>
          )}
          <span className="hidden items-center gap-1.5 rounded-full bg-elevated px-3 py-1.5 text-xs font-medium text-muted sm:flex">
            <Users size={14} /> {count}
          </span>
          {sfuInfo && (
            <Chip className="hidden sm:inline-flex" title={sfuInfo.configured ? "LiveKit SFU" : "Mesh WebRTC"}>
              {sfuInfo.configured ? "SFU" : "Mesh"}
            </Chip>
          )}
        </div>
      </header>

      <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center">
        <NetworkWarning state={network} />
      </div>

      {/* Stage */}
      <main className="min-h-0 flex-1 px-3 pb-3 sm:px-4">
        {sharer || boardOpen ? (
          <div className="flex h-full flex-col gap-3 lg:flex-row">
            {boardOpen ? (
              <div className="min-h-0 flex-1">
                <Whiteboard
                  strokes={room.strokes}
                  onStroke={room.addStroke}
                  onClear={room.clearBoard}
                  onClose={() => setBoardOpen(false)}
                />
              </div>
            ) : (
              <VideoTile
                {...sharer}
                isSpeaking={sharer.id === activeSpeakerId}
                sinkId={speakerId}
                fit="contain"
                className="min-h-0 flex-1"
              />
            )}
            <div className="no-scrollbar flex shrink-0 gap-3 overflow-auto lg:w-60 lg:flex-col">
              {others.map((t) => (
                <VideoTile
                  key={t.id}
                  {...t}
                  isSpeaking={t.id === activeSpeakerId}
                  sinkId={speakerId}
                  className="aspect-video w-40 shrink-0 lg:w-full"
                />
              ))}
            </div>
          </div>
        ) : (
          <div className={cn("scroll-thin grid h-full gap-3 overflow-y-auto p-0.5", gridCols)}>
            {tiles.map((t) => (
              <VideoTile
                key={t.id}
                {...t}
                isSpeaking={t.id === activeSpeakerId}
                sinkId={speakerId}
                className="min-h-0"
              />
            ))}
          </div>
        )}
      </main>

      {/* Controls */}
      <footer className="safe-bottom shrink-0 border-t border-line bg-surface/90 px-3 py-3 backdrop-blur">
        {room.blurEnabled && !localMedia.cameraOff && (
          <div className="mx-auto mb-2.5 flex max-w-3xl flex-wrap items-center justify-center gap-1.5">
            {BACKGROUND_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => room.applyBackgroundMode(preset.id)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-medium transition",
                  room.backgroundMode === preset.id
                    ? "bg-accent text-on-accent"
                    : "bg-elevated text-muted hover:text-ink",
                )}
              >
                {preset.label}
              </button>
            ))}
            <label
              className={cn(
                "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition",
                room.backgroundMode === "custom"
                  ? "bg-accent text-on-accent"
                  : "bg-elevated text-muted hover:text-ink",
              )}
            >
              Custom image
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) room.applyCustomBackground(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        )}
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-2 sm:gap-2.5">
          <ControlButton
            label={localMedia.muted ? t("room.unmute") : t("room.mute")}
            onClick={room.toggleMute}
            disabled={!room.hasMic}
            active={localMedia.muted}
          >
            {localMedia.muted ? <MicOff size={20} /> : <Mic size={20} />}
          </ControlButton>
          <ControlButton
            label={pttEnabled ? "PTT On (Space)" : t("room.pushToTalk")}
            onClick={() => {
              const next = !pttEnabled;
              setPttEnabled(next);
              if (next && !localMedia.muted) room.toggleMute();
            }}
            disabled={!room.hasMic}
            active={pttEnabled}
          >
            <Mic size={18} />
          </ControlButton>
          {typeof document !== "undefined" && document.pictureInPictureEnabled && (
            <ControlButton
              label="PiP"
              onClick={() => {
                const vid = Array.from(document.querySelectorAll("video")).find(
                  (v) => !v.classList.contains("hidden") && v.srcObject,
                );
                if (!vid) return;
                if (document.pictureInPictureElement) {
                  document.exitPictureInPicture().catch(() => { });
                } else {
                  vid.requestPictureInPicture?.().catch(() => { });
                }
              }}
            >
              <PictureInPicture2 size={20} />
            </ControlButton>
          )}
          <ControlButton
            label={localMedia.cameraOff ? t("room.startVideo") : t("room.stopVideo")}
            onClick={room.toggleCamera}
            active={localMedia.cameraOff}
          >
            {localMedia.cameraOff ? <VideoOff size={20} /> : <Video size={20} />}
          </ControlButton>
          <ControlButton
            label={room.blurEnabled ? t("room.disableBlur") : t("room.backgroundBlur")}
            onClick={room.toggleBackgroundBlur}
            disabled={localMedia.cameraOff}
            active={room.blurEnabled}
          >
            <Sparkles size={20} />
          </ControlButton>
          <ControlButton
            label={localMedia.sharingScreen ? t("room.stopSharing") : t("room.shareScreen")}
            onClick={room.toggleScreenShare}
            active={localMedia.sharingScreen}
          >
            {localMedia.sharingScreen ? <MonitorOff size={20} /> : <Monitor size={20} />}
          </ControlButton>
          <ControlButton label={t("room.whiteboard")} onClick={() => setBoardOpen((v) => !v)} active={boardOpen}>
            <span className="relative">
              <PenLine size={20} />
              {!boardOpen && strokeCount > seenStrokes && (
                <span className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-orange" />
              )}
            </span>
          </ControlButton>
          <ControlButton
            label={localMedia.handRaised ? t("room.lowerHand") : t("room.raiseHand")}
            onClick={room.toggleRaiseHand}
            active={localMedia.handRaised}
          >
            <Hand size={20} />
          </ControlButton>
          <ControlButton label={t("room.reactions")} onClick={(e) => setReactionAnchor(e.currentTarget)}>
            <Smile size={20} />
          </ControlButton>
          <ControlButton
            label={room.recording ? t("room.stopRecording") : t("room.record")}
            onClick={room.toggleRecording}
            active={room.recording}
          >
            {room.recording ? <Square size={18} /> : <CircleDot size={20} />}
          </ControlButton>
          <ControlButton
            label={t("room.chat")}
            onClick={() => {
              setPanelTab("chat");
              setPanelOpen(true);
            }}
          >
            <MessageSquare size={20} />
          </ControlButton>
          <ControlButton
            label={t("room.people")}
            onClick={() => {
              setPanelTab("people");
              setPanelOpen(true);
            }}
          >
            <Users size={20} />
          </ControlButton>
          <ControlButton label={t("room.devices")} onClick={() => setDevicesOpen(true)}>
            <SlidersHorizontal size={20} />
          </ControlButton>
          <ControlButton label={t("room.leaveMeeting")} onClick={handleLeave} danger wide>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <PhoneOff size={19} />
              <span className="hidden sm:inline">{t("room.leave")}</span>
            </span>
          </ControlButton>
          {room.isHost && (
            <Button variant="danger-outline" size="sm" onClick={handleEndForAll}>
              {t("room.endForAll")}
            </Button>
          )}
        </div>
        {room.error && <p className="mt-2 text-center text-xs text-danger">{room.error}</p>}
      </footer>

      <Popover open={Boolean(reactionAnchor)} anchorEl={reactionAnchor} onClose={() => setReactionAnchor(null)} placement="top">
        <div className="flex gap-1 p-1.5">
          {MEETING_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                room.sendReaction(emoji);
                setReactionAnchor(null);
              }}
              className="grid h-10 w-10 place-items-center rounded-full text-xl transition hover:scale-125 hover:bg-elevated"
            >
              {emoji}
            </button>
          ))}
        </div>
      </Popover>

      <Drawer open={panelOpen} onClose={() => setPanelOpen(false)} label={t("room.panel")}>
        {sideDrawer}
      </Drawer>

      <DevicePickerModal
        open={devicesOpen}
        onClose={() => setDevicesOpen(false)}
        selectedDevices={{ ...room.selectedDevices, audioOutput: speakerId }}
        onSelectMic={room.switchMic}
        onSelectCamera={room.switchCamera}
        onSelectSpeaker={setSpeakerId}
      />
    </div>
  );
};

export default MeetingRoomPage;
