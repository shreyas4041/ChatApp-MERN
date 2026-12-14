import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import EmojiPicker from "./EmojiPicker";
import useCustomEmojis from "../../hooks/useCustomEmojis";
import { SLASH_COMMANDS, parseSlashCommand } from "../../utils/slashCommands";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  BarChart3,
  Clock,
  Contact,
  File as FileIcon,
  Film,
  Image as ImageIcon,
  MapPin,
  Mic,
  Music,
  Paperclip,
  Plus,
  Reply,
  SendHorizontal,
  Smile,
  Square,
  Trash2,
  X,
} from "lucide-react";
import api from "../../api";
import { saveConversationDraft } from "../../redux/actions/chatActions";
import { DRAFT_DISCARDED, loadLocalDraft, saveLocalDraft } from "../../utils/drafts";
import { IconButton, Menu, MenuItem, Popover, Tabs, cn } from "../ui";
import VoicePlayer from "./VoicePlayer";
import MentionList, { useMentionCandidates } from "./MentionList";
import { mentionQueryAt } from "../../utils/mentions";
import { compressImage, isCompressible } from "../../utils/imageCompression";
import { useTranslation } from "../../i18n";

const fileIconFor = (file) => {
  const type = file?.type || "";
  if (type.includes("image")) return ImageIcon;
  if (type.includes("video")) return Film;
  if (type.includes("audio")) return Music;
  return FileIcon;
};

const formatSize = (bytes) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${(bytes / 1024).toFixed(1)} KB`;

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const WAVE_BARS = 20;
const MAX_FILES = 10;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const useVoiceRecorder = (onDone) => {
  const { t } = useTranslation();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState(() => Array(WAVE_BARS).fill(0.18));
  const [preview, setPreview] = useState(null); // { file, url }

  const recorderRef = useRef(null);
  const modeRef = useRef("send"); // "send" | "preview" | "discard"
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const previewUrlRef = useRef(null);
  const recognitionRef = useRef(null);
  const transcriptRef = useRef("");

  useEffect(() => {
    if (!recording) return undefined;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  const stopMeter = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
  };

  useEffect(
    () => () => {
      modeRef.current = "discard";
      stopMeter();
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const start = async () => {
    if (recording) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      toast.error(t("compose.noVoiceSupport"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm", "audio/ogg", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      modeRef.current = "send";
      transcriptRef.current = "";

      // Optional live Web Speech API transcription during voice note recording.
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.continuous = true;
          rec.interimResults = false;
          rec.onresult = (ev) => {
            const parts = [];
            for (let i = 0; i < ev.results.length; i += 1) {
              if (ev.results[i]?.[0]?.transcript) parts.push(ev.results[i][0].transcript.trim());
            }
            transcriptRef.current = parts.join(" ").trim();
          };
          rec.onerror = () => {};
          rec.start();
          recognitionRef.current = rec;
        } catch {
          recognitionRef.current = null;
        }
      }

      // Live microphone waveform sampling
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          audioCtxRef.current = ctx;
          const buf = new Uint8Array(analyser.frequencyBinCount);
          let lastTick = 0;
          const sample = (now) => {
            if (!audioCtxRef.current) return;
            if (now - lastTick > 70) {
              lastTick = now;
              analyser.getByteFrequencyData(buf);
              let sum = 0;
              for (let i = 0; i < buf.length; i += 1) sum += buf[i];
              const level = Math.min(1, Math.max(0.15, (sum / buf.length) / 110));
              setLevels((prev) => [...prev.slice(1), level]);
            }
            rafRef.current = requestAnimationFrame(sample);
          };
          rafRef.current = requestAnimationFrame(sample);
        } catch {
          /* ignore analyzer failures */
        }
      }

      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        stopMeter();
        try {
          recognitionRef.current?.stop();
        } catch {
          /* ignore */
        }
        recognitionRef.current = null;
        stream.getTracks().forEach((t) => t.stop());
        const action = modeRef.current;
        if (action === "discard" || chunks.length === 0) return;
        const type = (recorder.mimeType || "audio/webm").split(";")[0];
        const extension = type.split("/")[1] || "webm";
        const file = new File(chunks, `voice-message-${Date.now()}.${extension}`, { type });
        const transcript = transcriptRef.current;
        if (action === "preview") {
          if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
          const url = URL.createObjectURL(file);
          previewUrlRef.current = url;
          setPreview({ file, url, transcript });
        } else {
          onDone(file, transcript ? { transcript } : {});
        }
      };

      recorder.start();
      recorderRef.current = recorder;
      setSeconds(0);
      setLevels(Array(WAVE_BARS).fill(0.18));
      setRecording(true);
    } catch (e) {
      toast.error(t("compose.micNeeded"));
    }
  };

  const finish = (mode) => {
    modeRef.current = mode;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    else stopMeter();
    setRecording(false);
  };

  const clearPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreview(null);
  };

  const sendPreview = () => {
    if (!preview?.file) return;
    const { file: f, transcript } = preview;
    clearPreview();
    onDone(f, transcript ? { transcript } : {});
  };

  return {
    recording,
    seconds,
    levels,
    preview,
    start,
    send: () => finish("send"),
    stopForPreview: () => finish("preview"),
    cancel: () => {
      finish("discard");
      clearPreview();
    },
    sendPreview,
  };
};

const MessageInput = React.forwardRef(({
  conversation,
  replyTo,
  onCancelReply,
  onRestoreReply,
  onSendMessage,
  onFileUpload,
  onTyping,
  onOpenPoll,
  onOpenSchedule,
  onOpenShare,
  onCommand,
  disabled,
  disabledReason,
}, ref) => {
  const dispatch = useDispatch();
  const customEmojis = useCustomEmojis(conversation);
  const currentUser = useSelector((state) => state.auth.user);
  const [message, setMessage] = useState("");
  const [stagedFiles, setStagedFiles] = useState([]);
  const [keepOriginal, setKeepOriginal] = useState(false);
  const { t } = useTranslation();
  const [emojiAnchor, setEmojiAnchor] = useState(null);
  const [plusAnchor, setPlusAnchor] = useState(null);
  const [pickerTab, setPickerTab] = useState("emoji");
  const [gifQuery, setGifQuery] = useState("");
  const [gifData, setGifData] = useState({ gifs: [], stickers: [] });
  const [mentionQuery, setMentionQuery] = useState(null);

  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const draftSyncTimerRef = useRef(null);
  const textareaRef = useRef(null);
  const holdStartedRef = useRef(0);
  const voice = useVoiceRecorder(onFileUpload);
  const convId = conversation?._id;

  // Used by the file picker, paste, and drag-and-drop onto the chat.
  const addFiles = (list) => {
    if (disabled) return;
    const incoming = Array.from(list || []);
    const small = incoming.filter((f) => f.size <= MAX_FILE_BYTES);
    if (small.length < incoming.length) toast.warning(t("compose.tooLarge"));
    setStagedFiles((current) => {
      const next = [...current, ...small];
      if (next.length > MAX_FILES) toast.warning(t("compose.maxFiles", { count: MAX_FILES }));
      return next.slice(0, MAX_FILES);
    });
  };
  useImperativeHandle(ref, () => ({ addFiles }));

  const handlePaste = (e) => {
    const files = Array.from(e.clipboardData?.files || []);
    if (!files.length) return;
    e.preventDefault();
    addFiles(files);
  };

  // Release after holding >450ms sends immediately; a quick tap locks hands-free recording.
  useEffect(() => {
    if (!voice.recording) return undefined;
    const onPointerUp = () => {
      if (holdStartedRef.current && Date.now() - holdStartedRef.current >= 450) {
        holdStartedRef.current = 0;
        voice.send();
      } else {
        holdStartedRef.current = 0;
      }
    };
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [voice]);

  // Load saved draft when switching conversations.
  useEffect(() => {
    if (!convId) return;
    const local = loadLocalDraft(currentUser?._id, convId);
    const initialText = local.text || conversation?.draft || "";
    setMessage(initialText);
    if (local.replyTo || conversation?.draftReplyTo) {
      onRestoreReply?.(local.replyTo || conversation.draftReplyTo);
    }
    setMentionQuery(null);
    setStagedFiles([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId]);

  useEffect(() => {
    const onDiscard = (e) => e.detail === convId && setMessage("");
    window.addEventListener(DRAFT_DISCARDED, onDiscard);
    return () => window.removeEventListener(DRAFT_DISCARDED, onDiscard);
  }, [convId]);

  // Persist draft locally immediately & sync to backend (debounced).
  useEffect(() => {
    if (!convId) return;
    saveLocalDraft(currentUser?._id, convId, message, replyTo);
    clearTimeout(draftSyncTimerRef.current);
    draftSyncTimerRef.current = setTimeout(() => {
      dispatch(saveConversationDraft(convId, message, replyTo));
    }, 800);
    return () => clearTimeout(draftSyncTimerRef.current);
  }, [message, replyTo, convId, currentUser?._id, dispatch]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [message]);

  useEffect(() => () => clearTimeout(typingTimeoutRef.current), []);

  // Fetch GIFs & stickers when picker opens or query changes.
  useEffect(() => {
    if (!emojiAnchor || pickerTab === "emoji") return;
    const timer = setTimeout(() => {
      api
        .get(`/messages/gifs?q=${encodeURIComponent(gifQuery)}`)
        .then(({ data }) => setGifData(data || { gifs: [], stickers: [] }))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [emojiAnchor, pickerTab, gifQuery]);

  const mentionCandidates = useMentionCandidates(mentionQuery, conversation);

  // "/rem" shows matching commands.
  const commandHints = /^\/[a-z]*$/i.test(message)
    ? SLASH_COMMANDS.filter((c) => `/${c.name}`.startsWith(message.toLowerCase()))
    : [];

  // Ctrl/Cmd+B and +I wrap the selection in formatting marks.
  const wrapSelection = (mark) => {
    const el = textareaRef.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end } = el;
    setMessage(message.slice(0, start) + mark + message.slice(start, end) + mark + message.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + mark.length, end + mark.length);
    });
  };

  const detectMention = (text, cursorPos) => {
    if (!conversation?.isGroupChat) {
      setMentionQuery(null);
      return;
    }
    setMentionQuery(mentionQueryAt(text, cursorPos ?? text.length));
  };

  const insertMention = (username) => {
    const el = textareaRef.current;
    const pos = el?.selectionStart ?? message.length;
    const before = message.slice(0, pos);
    const after = message.slice(pos);
    const updatedBefore = before.replace(/@[a-zA-Z0-9_.-]*$/, `@${username} `);
    setMessage(updatedBefore + after);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(updatedBefore.length, updatedBefore.length);
    });
  };

  const handleChange = (e) => {
    const val = e.target.value;
    setMessage(val);
    detectMention(val, e.target.selectionStart);
    if (onTyping) {
      onTyping(true);
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => onTyping(false), 1500);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    let text = message.trim();
    const files = stagedFiles;
    if ((!text && !files.length) || disabled) return;

    const command = onCommand && !files.length ? parseSlashCommand(text) : null;
    if (command?.name === "shrug") text = `${command.args} ¯\\_(ツ)_/¯`.trim();
    else if (command && !(await onCommand(command))) return; // keep the text to fix it

    if (text && (!command || command.name === "shrug")) onSendMessage(text, "text");

    setMessage("");
    setStagedFiles([]);
    setMentionQuery(null);
    saveLocalDraft(currentUser?._id, convId, "", null);
    dispatch(saveConversationDraft(convId, "", null));
    if (fileInputRef.current) fileInputRef.current.value = null;
    if (onTyping) {
      onTyping(false);
      clearTimeout(typingTimeoutRef.current);
    }
    textareaRef.current?.focus();
    // One after another, so they arrive in order.
    const original = keepOriginal;
    setKeepOriginal(false);
    for (const file of files) await onFileUpload(original ? file : await compressImage(file));
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && ["b", "i"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      wrapSelection(e.key.toLowerCase() === "b" ? "**" : "_");
      return;
    }
    if (commandHints.length > 0 && e.key === "Tab") {
      e.preventDefault();
      setMessage(`/${commandHints[0].name} `);
      return;
    }
    if (mentionCandidates.length > 0 && e.key === "Tab") {
      e.preventDefault();
      insertMention(mentionCandidates[0].username);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const insertEmoji = (emoji) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? message.length;
    const end = el?.selectionEnd ?? message.length;
    setMessage(message.slice(0, start) + emoji + message.slice(end));
    setEmojiAnchor(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const hasContent = Boolean(message.trim() || stagedFiles.length);

  return (
    <div className="relative mx-auto w-full max-w-4xl shrink-0 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1 sm:px-4 sm:pb-4">
      <MentionList candidates={mentionCandidates} onPick={insertMention} />

      {commandHints.length > 0 && (
        <div className="mb-2 max-w-md rounded-2xl border border-line bg-surface p-1.5 shadow-soft">
          {commandHints.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => {
                setMessage(`/${c.name} `);
                textareaRef.current?.focus();
              }}
              className="flex w-full items-baseline gap-3 rounded-xl px-2.5 py-1.5 text-left hover:bg-elevated"
            >
              <span className="font-mono text-xs font-semibold text-ink">{c.usage}</span>
              <span className="truncate text-xs text-muted">{c.help}</span>
            </button>
          ))}
        </div>
      )}

      {replyTo && (
        <div className="mb-2 flex items-center gap-3 rounded-2xl border-l-4 border-accent bg-elevated px-3 py-2">
          <Reply size={16} className="shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-accent">
              {t("compose.replyingTo", { name: replyTo.sender?.username || "user" })}
            </p>
            <p className="truncate text-xs text-muted">
              {replyTo.content || replyTo.fileName || `[${replyTo.type}]`}
            </p>
          </div>
          <IconButton size="sm" label={t("compose.cancelReply")} onClick={onCancelReply}>
            <X size={15} />
          </IconButton>
        </div>
      )}

      {stagedFiles.length > 0 && (
        <ul className="scroll-thin mb-2 flex max-h-40 animate-fade-in flex-col gap-1.5 overflow-y-auto">
          {stagedFiles.map((file, index) => {
            const Icon = fileIconFor(file);
            return (
              <li key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-2xl bg-elevated px-3 py-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface text-accent">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{file.name}</p>
                  <p className="text-xs text-muted">{formatSize(file.size)}</p>
                </div>
                <IconButton
                  size="sm"
                  label={t("compose.removeAttachment")}
                  onClick={() => setStagedFiles((list) => list.filter((_, i) => i !== index))}
                >
                  <X size={16} />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}

      {stagedFiles.some(isCompressible) && (
        <label className="mb-2 flex cursor-pointer items-center gap-2 px-1 text-xs text-muted">
          <input
            type="checkbox"
            checked={keepOriginal}
            onChange={(e) => setKeepOriginal(e.target.checked)}
            className="h-4 w-4 accent-[rgb(var(--accent))]"
          />
          {t("upload.original")}
        </label>
      )}

      {voice.recording ? (
        <div className="flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-elevated px-3">
          <IconButton size="sm" tone="danger" label={t("compose.discardRecording")} onClick={voice.cancel}>
            <Trash2 size={18} />
          </IconButton>
          <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-danger" />
          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-ink">
            {clock(voice.seconds)}
          </span>
          <div className="flex h-7 flex-1 items-center gap-[3px] overflow-hidden px-1" aria-hidden="true">
            {voice.levels.map((lvl, idx) => (
              <span
                key={idx}
                className="w-[3px] flex-1 rounded-full bg-danger/80 transition-[height] duration-75"
                style={{ height: `${Math.round(lvl * 24)}px` }}
              />
            ))}
          </div>
          <IconButton size="sm" label={t("compose.stopPreview")} onClick={voice.stopForPreview}>
            <Square size={15} />
          </IconButton>
          <IconButton tone="solid" label={t("compose.sendVoice")} onClick={voice.send}>
            <SendHorizontal size={18} />
          </IconButton>
        </div>
      ) : voice.preview ? (
        <div className="flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-elevated px-3 py-1.5">
          <IconButton size="sm" tone="danger" label={t("compose.discardVoice")} onClick={voice.cancel}>
            <Trash2 size={18} />
          </IconButton>
          <div className="min-w-0 flex-1 overflow-x-auto">
            <VoicePlayer src={voice.preview.url} seed="voice-preview" own={false} />
          </div>
          <IconButton tone="solid" label={t("compose.sendVoice")} onClick={voice.sendPreview}>
            <SendHorizontal size={18} />
          </IconButton>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className={cn("flex min-h-[52px] items-end gap-1 rounded-2xl bg-elevated px-2 py-1.5", disabled && "opacity-60")}
        >
          <IconButton
            label={t("compose.moreActions")}
            disabled={disabled}
            onClick={(e) => setPlusAnchor(e.currentTarget)}
          >
            <Plus size={20} strokeWidth={1.8} />
          </IconButton>
          <IconButton
            label={disabled ? disabledReason || t("compose.attachDisabled") : t("compose.attach")}
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip size={20} strokeWidth={1.8} />
          </IconButton>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            disabled={disabled}
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = null;
            }}
          />

          <textarea
            ref={textareaRef}
            rows={1}
            value={message}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            disabled={disabled}
            placeholder={
              disabled
                ? disabledReason || t("compose.cantMessage")
                : conversation?.isGroupChat
                  ? t("compose.placeholderGroup")
                  : t("compose.placeholder")
            }
            aria-label={t("compose.messageLabel")}
            className="max-h-[132px] min-h-[40px] min-w-0 flex-1 resize-none bg-transparent py-2.5 text-sm leading-5 text-ink outline-none placeholder:text-faint focus-visible:ring-0"
          />

          <IconButton label={t("compose.emojiButton")} disabled={disabled} onClick={(e) => setEmojiAnchor(e.currentTarget)}>
            <Smile size={20} strokeWidth={1.8} />
          </IconButton>
          {!hasContent && (
            <IconButton
              label={t("compose.recordLabel")}
              title={t("compose.recordHint")}
              disabled={disabled}
              onPointerDown={() => {
                if (disabled || voice.recording) return;
                holdStartedRef.current = Date.now();
                voice.start();
              }}
            >
              <Mic size={20} strokeWidth={1.8} />
            </IconButton>
          )}
          <button
            type="submit"
            aria-label={t("compose.sendLabel")}
            disabled={disabled || !hasContent}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition",
              hasContent && !disabled
                ? "bg-accent text-on-accent shadow-sm hover:brightness-110"
                : "text-faint",
            )}
          >
            <span className="hidden sm:inline">{t("compose.send")}</span>
            <SendHorizontal size={16} strokeWidth={1.8} />
          </button>
        </form>
      )}

      <Menu open={Boolean(plusAnchor)} anchorEl={plusAnchor} onClose={() => setPlusAnchor(null)} placement="top-start">
        <MenuItem icon={<BarChart3 size={17} />} onClick={() => onOpenPoll?.()}>
          {t("compose.createPoll")}
        </MenuItem>
        <MenuItem icon={<Clock size={17} />} onClick={() => onOpenSchedule?.(message)}>
          {t("compose.schedule")}
        </MenuItem>
        <MenuItem icon={<MapPin size={17} />} onClick={() => onOpenShare?.("location")}>
          {t("compose.shareLocation")}
        </MenuItem>
        <MenuItem icon={<Contact size={17} />} onClick={() => onOpenShare?.("contact")}>
          {t("compose.shareContact")}
        </MenuItem>
      </Menu>

      <Popover open={Boolean(emojiAnchor)} anchorEl={emojiAnchor} onClose={() => setEmojiAnchor(null)} placement="top-end">
        <div className="w-[330px] max-w-[90vw] p-2">
          <Tabs
            fullWidth
            className="mb-2"
            value={pickerTab}
            onChange={setPickerTab}
            tabs={[
              { value: "emoji", label: t("compose.emoji") },
              { value: "gif", label: "GIFs" },
              { value: "sticker", label: t("compose.stickers") },
            ]}
          />
          {pickerTab === "emoji" ? (
            <EmojiPicker onPick={insertEmoji} customEmojis={customEmojis} />
          ) : (
            <div className="flex flex-col gap-2">
              <input
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder={pickerTab === "gif" ? t("compose.searchGifs") : t("compose.searchStickers")}
                className="h-9 rounded-xl bg-elevated px-3 text-sm text-ink outline-none placeholder:text-faint"
              />
              {pickerTab === "gif" ? (
                <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto">
                  {gifData.gifs.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        onSendMessage(g.title, "gif", { fileUrl: g.url, fileName: g.title });
                        setEmojiAnchor(null);
                      }}
                      className="overflow-hidden rounded-xl bg-elevated text-left transition hover:ring-2 hover:ring-accent"
                    >
                      <img src={g.url} alt={g.title} className="h-24 w-full object-cover" loading="lazy" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto">
                  {gifData.stickers.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onSendMessage(JSON.stringify(s), "sticker");
                        setEmojiAnchor(null);
                      }}
                      className="flex flex-col items-center justify-center rounded-2xl p-3 text-white transition hover:scale-[1.03]"
                      style={{ backgroundColor: s.bg }}
                    >
                      <span className="text-3xl">{s.emoji}</span>
                      <span className="mt-1 text-xs font-extrabold tracking-wider">{s.text}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Popover>
    </div>
  );
});
MessageInput.displayName = "MessageInput";

export default MessageInput;
