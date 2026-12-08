import React, { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Pause, Play } from "lucide-react";
import { cn } from "../ui";

const BARS = 32;
const SPEEDS = [1, 1.5, 2];

const format = (seconds) => {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
};

// A stable, voice-like bar pattern per message (decorative waveform).
const barsFor = (seed = "") => {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 100003;
  return Array.from({ length: BARS }, (_, i) => {
    h = (h * 73 + i * 11 + 29) % 100003;
    return 6 + (h % 18);
  });
};

// Play button + waveform + playback speed (1x / 1.5x / 2x) + collapsible transcript.
const VoicePlayer = ({
  src,
  seed,
  own,
  messageId,
  transcript: initialTranscript = "",
  onSaveTranscript,
}) => {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [transcript, setTranscript] = useState(initialTranscript || "");
  const [showTranscript, setShowTranscript] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialTranscript || "");
  const [saving, setSaving] = useState(false);
  const bars = useMemo(() => barsFor(seed), [seed]);

  useEffect(() => {
    setTranscript(initialTranscript || "");
    setDraft(initialTranscript || "");
  }, [initialTranscript]);

  const speed = SPEEDS[speedIdx];

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  // Recorded webm files report Infinity until fully read.
  const known = Number.isFinite(duration) && duration > 0;
  const progress = known ? time / duration : 0;

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.playbackRate = speed;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const seek = (e) => {
    if (!known) return;
    const box = e.currentTarget.getBoundingClientRect();
    audioRef.current.currentTime = ((e.clientX - box.left) / box.width) * duration;
  };

  const cycleSpeed = () => setSpeedIdx((i) => (i + 1) % SPEEDS.length);

  const saveTranscript = async () => {
    if (!messageId || !onSaveTranscript) return;
    setSaving(true);
    const data = await onSaveTranscript(draft);
    if (data) {
      setTranscript(data.transcript || "");
      setEditing(false);
    }
    setSaving(false);
  };

  return (
    <div className="w-[min(290px,68vw)]">
      <div className="flex items-center gap-2">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => {
          if (audioRef.current) audioRef.current.playbackRate = speed;
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setTime(0);
        }}
        onTimeUpdate={(e) => setTime(e.target.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.target.duration)}
        onDurationChange={(e) => setDuration(e.target.duration)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-full transition active:scale-95",
          own ? "bg-white text-accent" : "bg-accent text-on-accent",
        )}
      >
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
      </button>
      <div className="flex h-7 flex-1 cursor-pointer items-center gap-[2px]" onClick={seek} aria-hidden="true">
        {bars.map((height, i) => (
          <span
            key={i}
            className={cn(
              "w-[3px] rounded-full transition-colors",
              own
                ? i / BARS < progress ? "bg-white" : "bg-white/45"
                : i / BARS < progress ? "bg-accent" : "bg-accent/40",
            )}
            style={{ height }}
          />
        ))}
      </div>
      <span className={cn("shrink-0 text-[11px] tabular-nums", own ? "text-white/75" : "text-muted")}>
        {format(playing || time ? time : duration)}
      </span>
      <button
        type="button"
        onClick={cycleSpeed}
        aria-label="Playback speed"
        title="Change playback speed"
        className={cn(
          "shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums transition",
          own
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-surface text-ink hover:bg-line",
        )}
      >
        {speed}x
      </button>
      </div>
      {messageId && (
        <div className="mt-1.5">
          <button
            type="button"
            onClick={() => {
              setShowTranscript((v) => !v);
              if (!transcript) setEditing(true);
            }}
            className={cn(
              "inline-flex items-center gap-1 text-[11px] font-medium opacity-80 hover:opacity-100",
              own ? "text-white" : "text-accent",
            )}
          >
            <FileText size={12} />
            {showTranscript ? "Hide transcript" : transcript ? "Transcript" : "Add transcript"}
          </button>
          {showTranscript && (
            <div
              className={cn(
                "mt-1 rounded-xl px-2.5 py-1.5 text-xs",
                own ? "bg-black/20 text-white" : "bg-surface text-ink",
              )}
            >
              {editing ? (
                <div className="space-y-1.5">
                  <textarea
                    rows={2}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Type or paste transcript..."
                    className="w-full rounded-lg border border-line bg-canvas px-2 py-1 text-xs text-ink"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={saveTranscript}
                      className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-semibold text-white"
                    >
                      {saving ? "Saving..." : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="rounded-md px-2 py-0.5 text-[11px] opacity-80"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <p className="whitespace-pre-wrap break-words">{transcript || "No transcript yet."}</p>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="shrink-0 text-[10px] underline opacity-75 hover:opacity-100"
                  >
                    Edit
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default VoicePlayer;
