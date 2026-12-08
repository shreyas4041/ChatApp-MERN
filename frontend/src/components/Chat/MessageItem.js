import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import DOMPurify from "dompurify";
import {
  BellRing,
  Check,
  CheckCheck,
  CheckSquare,
  MailOpen,
  MessageSquareText,
  Plus,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  Forward,
  Info,
  Languages,
  MapPin,
  MoreHorizontal,
  Pencil,
  Pin,
  Reply,
  Smile,
  Star,
  Timer,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import api, { API_URL } from "../../api";
import {
  addReaction,
  closePollAction,
  deleteMessage,
  forwardMessagesAction,
  removeReaction,
  saveMessageTranscript,
  toggleStarMessage,
  translateMessageAction,
  updateMessage,
  votePollAction,
} from "../../redux/actions/chatActions";
import { downloadFile } from "../../utils/downloadUtils";
import { Avatar, Button, IconButton, Menu, MenuDivider, MenuItem, Modal, Popover, cn } from "../ui";
import EmojiPicker from "./EmojiPicker";
import ReactionsModal, { ReactionGlyph } from "./ReactionsModal";
import useCustomEmojis from "../../hooks/useCustomEmojis";
import { renderRichText } from "../../utils/richText";
import MediaPreviewModal from "./MediaPreviewModal";
import ForwardMessageModal from "./ForwardMessageModal";
import VoicePlayer from "./VoicePlayer";

const REACTION_EMOJIS = ["❤️", "😂", "😮", "😢", "👍", "👎"];

const getFullFileUrl = (relativePath) => {
  if (!relativePath) return null;
  if (/^https?:\/\//i.test(relativePath)) return relativePath;
  const backendBaseUrl = API_URL?.replace("/api", "") || "http://localhost:8080";
  return `${backendBaseUrl}${relativePath}`;
};

const formatBytes = (bytes) => {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

const LinkPreviewCard = ({ preview, isOwnMessage }) => {
  if (!preview?.url) return null;
  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={cn(
        "mt-2 flex overflow-hidden rounded-xl border text-left transition hover:opacity-90",
        isOwnMessage ? "border-white/20 bg-black/15" : "border-line bg-surface",
      )}
    >
      {preview.image && (
        <img src={preview.image} alt="" className="h-20 w-20 shrink-0 object-cover" loading="lazy" />
      )}
      <div className="min-w-0 flex-1 p-2.5">
        <p className="truncate text-[10px] font-semibold uppercase tracking-wider opacity-70">
          {preview.siteName || "Link"}
        </p>
        {preview.title && <p className="line-clamp-1 text-xs font-bold">{preview.title}</p>}
        {preview.description && <p className="line-clamp-2 text-[11px] opacity-80">{preview.description}</p>}
      </div>
    </a>
  );
};

const MessageItem = ({
  message,
  isOwnMessage,
  isPinned = false,
  isAdmin = false,
  highlighted = false,
  onReply,
  onJumpToMessage,
  onTogglePin,
  onShowReadBy,
  onReportMessage,
  onMessageContact,
  onOpenThread,
  onRemind,
  onMarkUnread,
  onStartSelect,
  selecting = false,
  selected = false,
  onToggleSelect,
  inThread = false,
}) => {
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth.user);
  const activeConversation = useSelector((state) => state.chat.activeConversation);

  const [menuAnchor, setMenuAnchor] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const rowRef = React.useRef(null);
  const customEmojis = useCustomEmojis(activeConversation);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content || "");
  const [lazyPreview, setLazyPreview] = useState(message.linkPreview || null);
  const [translated, setTranslated] = useState(null);
  const [translating, setTranslating] = useState(false);

  const handleTranslate = async (targetLang = "en") => {
    setTranslating(true);
    const data = await dispatch(translateMessageAction(message._id, targetLang));
    if (data) setTranslated(data);
    setTranslating(false);
  };

  useEffect(() => {
    setLazyPreview(message.linkPreview || null);
  }, [message.linkPreview]);

  useEffect(() => {
    if (message.type !== "text" || message.linkPreview || !message.content) return;
    const match = message.content.match(/https?:\/\/[^\s<]+/i);
    if (!match) return;
    let cancelled = false;
    api
      .get(`/messages/link-preview?url=${encodeURIComponent(match[0])}`)
      .then(({ data }) => {
        if (!cancelled && data?.url) setLazyPreview(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [message._id, message.type, message.content, message.linkPreview]);

  const isGroup = Boolean(activeConversation?.isGroupChat);
  const fileUrl = message.fileUrl ? getFullFileUrl(message.fileUrl) : null;
  const myReaction = message.reactions?.find(
    (r) => (r.user?._id || r.user) === currentUser?._id,
  )?.emoji;
  const isStarred = (message.starredBy || []).some((id) => (id?._id || id) === currentUser?._id);

  const sentAt = new Date(message.timestamp || message.createdAt);
  const timeLabel = sentAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const readers = new Set((message.readBy || []).map((r) => r?._id || r));
  const others = (activeConversation?.members || []).filter((m) => m._id !== currentUser?._id);
  const isRead = others.length > 0 ? others.every((m) => readers.has(m._id)) : readers.size > 1;
  const peerReadTimes = (message.readReceipts || [])
    .filter((r) => String(r.user?._id || r.user) !== String(currentUser?._id) && r.readAt)
    .map((r) => new Date(r.readAt).getTime())
    .filter((t) => Number.isFinite(t));
  const latestReadAt = peerReadTimes.length > 0 ? Math.max(...peerReadTimes) : null;
  const tickTitle = isRead
    ? latestReadAt
      ? `Read · ${new Date(latestReadAt).toLocaleString()}`
      : "Read"
    : `Sent · ${sentAt.toLocaleString()}`;

  const handleDownload = () => downloadFile(fileUrl, message.fileName);

  const saveEdit = () => {
    const next = editContent.trim();
    if (next && next !== message.content) dispatch(updateMessage(message._id, next));
    setIsEditing(false);
  };

  const react = (emoji) => {
    dispatch(emoji === myReaction ? removeReaction(message._id) : addReaction(message._id, emoji));
    setMenuAnchor(null);
  };

  const forwardTo = (conversations) => {
    setForwardOpen(false);
    dispatch(forwardMessagesAction([message], conversations));
  };

  const overlayDownload = (
    <IconButton
      tone="overlay"
      size="sm"
      label="Download"
      onClick={(e) => {
        e.stopPropagation();
        handleDownload();
      }}
      className="absolute bottom-2 right-2"
    >
      <Download size={15} />
    </IconButton>
  );

  const renderContent = () => {
    switch (message.type) {
      case "image":
      case "gif":
        if (!fileUrl) return <p className="text-sm opacity-70">[Image not available]</p>;
        return (
          <div
            role="button"
            tabIndex={0}
            onClick={() => setPreviewOpen(true)}
            onKeyDown={(e) => e.key === "Enter" && setPreviewOpen(true)}
            aria-label={`Preview ${message.fileName || "image"}`}
            className="relative block max-w-[min(320px,70vw)] cursor-zoom-in overflow-hidden rounded-xl"
          >
            <img
              src={fileUrl}
              alt={message.fileName || "Attachment"}
              loading="lazy"
              className="block max-h-80 w-full object-cover"
            />
            {message.type === "gif" && (
              <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                GIF
              </span>
            )}
            {overlayDownload}
          </div>
        );

      case "sticker": {
        let sticker = { emoji: "✨", text: message.content, bg: "#6366f1" };
        try {
          sticker = { ...sticker, ...JSON.parse(message.content) };
        } catch {
          /* plain fallback */
        }
        return (
          <div
            className="flex w-36 flex-col items-center justify-center rounded-2xl p-4 text-white shadow-sm"
            style={{ backgroundColor: sticker.bg }}
          >
            <span className="text-5xl leading-none">{sticker.emoji}</span>
            <span className="mt-2 text-xs font-extrabold tracking-wider">{sticker.text}</span>
          </div>
        );
      }

      case "poll": {
        const poll = message.poll || {};
        const totalVotes = (poll.options || []).reduce((sum, o) => sum + (o.votes?.length || 0), 0);
        const canClose = !poll.closed && (isOwnMessage || isAdmin);
        return (
          <div className="w-[min(310px,72vw)] space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[15px] font-bold leading-snug">{poll.question}</p>
              {poll.closed && (
                <span className="shrink-0 rounded-full bg-black/15 px-2 py-0.5 text-[10px] font-semibold">
                  Closed
                </span>
              )}
            </div>
            <div className="space-y-1.5">
              {(poll.options || []).map((opt) => {
                const count = opt.votes?.length || 0;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const voted = (opt.votes || []).some((v) => (v?._id || v) === currentUser?._id);
                return (
                  <button
                    key={opt._id}
                    type="button"
                    disabled={poll.closed}
                    onClick={() => dispatch(votePollAction(message._id, opt._id))}
                    className={cn(
                      "relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition",
                      isOwnMessage
                        ? "border-white/25 bg-black/10 hover:bg-black/20"
                        : "border-line bg-surface hover:border-accent",
                      voted && "ring-2 ring-current",
                    )}
                  >
                    <div
                      className={cn(
                        "absolute inset-y-0 left-0 transition-all",
                        isOwnMessage ? "bg-white/20" : "bg-accent/15",
                      )}
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between gap-2 font-medium">
                      <span className="truncate">
                        {voted ? "✓ " : ""}
                        {opt.text}
                      </span>
                      <span className="shrink-0 opacity-80">
                        {count} ({pct}%)
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] opacity-80">
              <span>
                {totalVotes} {totalVotes === 1 ? "vote" : "votes"}
                {poll.allowMultiple ? " · Multiple choice" : ""}
              </span>
              {canClose && (
                <button
                  type="button"
                  onClick={() => dispatch(closePollAction(message._id))}
                  className="font-semibold underline"
                >
                  Close poll
                </button>
              )}
            </div>
          </div>
        );
      }

      case "location": {
        const loc = message.location || {};
        const mapsUrl = `https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=16/${loc.lat}/${loc.lng}`;
        return (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "flex w-[min(280px,68vw)] items-center gap-3 rounded-xl p-3 transition hover:opacity-90",
              isOwnMessage ? "bg-on-accent/15" : "bg-surface",
            )}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-danger/15 text-danger">
              <MapPin size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{loc.label || "Shared location"}</p>
              <p className="text-[11px] opacity-75">
                {Number(loc.lat).toFixed(4)}, {Number(loc.lng).toFixed(4)}
              </p>
            </div>
            <ExternalLink size={15} className="shrink-0 opacity-70" />
          </a>
        );
      }

      case "contact": {
        const c = message.sharedContact || {};
        const fullName = [c.firstName, c.lastName].filter(Boolean).join(" ") || c.username;
        return (
          <div
            className={cn(
              "flex w-[min(270px,68vw)] items-center gap-3 rounded-xl p-3",
              isOwnMessage ? "bg-on-accent/15" : "bg-surface",
            )}
          >
            <Avatar src={c.avatar} name={fullName} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{fullName}</p>
              <p className="truncate text-xs opacity-75">@{c.username}</p>
            </div>
            {c.userId && c.userId !== currentUser?._id && onMessageContact && (
              <IconButton
                size="sm"
                label="Message contact"
                onClick={() => onMessageContact(c.userId)}
                className="!text-current"
              >
                <UserPlus size={16} />
              </IconButton>
            )}
          </div>
        );
      }

      case "video":
        if (!fileUrl) return <p className="text-sm opacity-70">[Video not available]</p>;
        return (
          <video
            src={fileUrl}
            controls
            preload="metadata"
            className="max-h-80 max-w-[min(320px,70vw)] rounded-xl bg-black"
          />
        );

      case "audio":
        if (!fileUrl) return <p className="text-sm opacity-70">[Audio not available]</p>;
        return (
          <VoicePlayer
            src={fileUrl}
            seed={message._id}
            own={isOwnMessage}
            messageId={message._id}
            transcript={message.transcript}
            onSaveTranscript={(text) => dispatch(saveMessageTranscript(message._id, text))}
          />
        );

      case "file": {
        if (!fileUrl) return <p className="text-sm opacity-70">[File not available]</p>;
        const isPDF = message.mimeType === "application/pdf";
        return (
          <div
            className={cn(
              "flex w-[min(300px,68vw)] items-center gap-3 rounded-xl p-2.5",
              isOwnMessage ? "bg-on-accent/10" : "bg-canvas",
            )}
          >
            <span
              className={cn(
                "grid h-10 w-10 shrink-0 place-items-center rounded-lg",
                isOwnMessage ? "bg-on-accent/15" : "bg-accent/10 text-accent",
              )}
            >
              <FileText size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{message.fileName || "File"}</p>
              <p className="text-xs opacity-70">{formatBytes(message.fileSize)}</p>
            </div>
            {isPDF && (
              <IconButton size="sm" label="Preview PDF" onClick={() => setPreviewOpen(true)} className="!text-current">
                <Eye size={17} />
              </IconButton>
            )}
            <IconButton size="sm" label="Download file" onClick={handleDownload} className="!text-current">
              <Download size={17} />
            </IconButton>
          </div>
        );
      }

      case "html":
        if (!message.content) return null;
        return (
          <div
            className="rich break-words text-[15px] leading-relaxed"
            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(message.content) }}
          />
        );

      default:
        return (
          <div>
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
              {renderRichText(message.content || "", {
                currentUsername: currentUser?.username,
                isOwn: isOwnMessage,
                emojis: customEmojis,
              })}
            </p>
            {lazyPreview && <LinkPreviewCard preview={lazyPreview} isOwnMessage={isOwnMessage} />}
            {translated && (
              <div
                className={cn(
                  "mt-2 rounded-xl border px-2.5 py-2 text-xs",
                  isOwnMessage ? "border-white/20 bg-black/20 text-white" : "border-line bg-surface text-ink",
                )}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <select
                    aria-label="Translation language"
                    value={translated.targetLang || "en"}
                    disabled={translating}
                    onChange={(e) => handleTranslate(e.target.value)}
                    className="rounded bg-transparent text-[11px] font-semibold uppercase opacity-80 outline-none"
                  >
                    <option value="en" className="text-black">EN</option>
                    <option value="hi" className="text-black">HI</option>
                    <option value="gu" className="text-black">GU</option>
                    <option value="es" className="text-black">ES</option>
                    <option value="fr" className="text-black">FR</option>
                  </select>
                  <button
                    type="button"
                    aria-label="Close translation"
                    onClick={() => setTranslated(null)}
                    className="opacity-70 hover:opacity-100"
                  >
                    <X size={12} />
                  </button>
                </div>
                <p className="whitespace-pre-wrap break-words">{translated.translatedText}</p>
              </div>
            )}
          </div>
        );
    }
  };

  const nameOf = (user) =>
    user?.username ||
    activeConversation?.members?.find((m) => m._id === (user?._id || user))?.username ||
    "Someone";
  // emoji -> names of the people who used it
  const reactionNames = (message.reactions || []).reduce((acc, r) => {
    if (r.emoji) (acc[r.emoji] = acc[r.emoji] || []).push(nameOf(r.user));
    return acc;
  }, {});

  const optionsButton = (
    <IconButton
      size="sm"
      label="Message options"
      onClick={(e) => setMenuAnchor(e.currentTarget)}
      className="self-center opacity-40 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
    >
      <MoreHorizontal size={17} />
    </IconButton>
  );

  return (
    <>
      <div
        ref={rowRef}
        data-message-id={message._id}
        className={cn(
          "group mb-1.5 flex items-end gap-2.5 rounded-2xl transition",
          isOwnMessage ? "justify-end" : "justify-start",
          highlighted && "bg-accent/15 ring-2 ring-accent/40",
          selecting && "cursor-pointer",
          selected && "bg-accent/10",
        )}
        // While selecting, a click anywhere on the row only ticks it.
        onClickCapture={
          selecting
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleSelect?.(message);
              }
            : undefined
        }
      >
        {selecting && (
          <input
            type="checkbox"
            checked={selected}
            readOnly
            aria-label="Select message"
            className={cn("h-4 w-4 shrink-0 self-center", isOwnMessage && "mr-auto")}
          />
        )}
        {!isOwnMessage && (
          <div className="w-9 shrink-0 sm:w-10">
            {message.showAvatar !== false && (
              <Avatar
                src={message.botName ? undefined : message.sender?.avatar}
                name={message.botName || message.sender?.username}
                size={36}
              />
            )}
          </div>
        )}

        {isOwnMessage && optionsButton}

        <div
          className={cn(
            "relative min-w-[96px] max-w-[84%] rounded-[18px] px-3.5 py-2.5 sm:max-w-[72%] md:max-w-[64%]",
            message.type === "sticker"
              ? "bg-transparent p-0"
              : isOwnMessage
                ? "rounded-br-[6px] bg-accent text-on-accent"
                : "rounded-bl-[6px] bg-elevated text-ink",
          )}
        >
          {!isOwnMessage && isGroup && !message.isForwarded && message.showAvatar !== false && (
            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-accent">
              {message.botName || message.sender?.username}
              {message.botName && (
                <span className="rounded bg-accent/15 px-1 text-[9px] font-bold uppercase">Bot</span>
              )}
            </p>
          )}

          {message.isForwarded && (
            <p className="mb-1.5 flex items-center gap-1 text-xs italic opacity-75">
              <Forward size={12} />
              Forwarded from {message.originalSender?.username || "someone"}
            </p>
          )}

          {message.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage?.(message.replyTo._id)}
              className={cn(
                "mb-2 block w-full rounded-xl border-l-4 px-2.5 py-1.5 text-left text-xs transition",
                isOwnMessage
                  ? "border-white/70 bg-black/15 hover:bg-black/25"
                  : "border-accent bg-surface hover:bg-line/40",
              )}
            >
              <p className="font-semibold opacity-90">
                @{message.replyTo.sender?.username || "message"}
              </p>
              <p className="truncate opacity-75">
                {message.replyTo.content || message.replyTo.fileName || `[${message.replyTo.type}]`}
              </p>
            </button>
          )}

          {isEditing ? (
            <div className="flex w-[min(320px,70vw)] flex-col gap-2">
              <textarea
                autoFocus
                rows={2}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    saveEdit();
                  }
                  if (e.key === "Escape") setIsEditing(false);
                }}
                className="w-full resize-none rounded-lg bg-black/15 p-2 text-[15px] text-inherit outline-none"
                aria-label="Edit message"
              />
              <div className="flex justify-end gap-1">
                <IconButton size="sm" label="Cancel edit" onClick={() => setIsEditing(false)} className="!text-current">
                  <X size={16} />
                </IconButton>
                <IconButton size="sm" label="Save edit" onClick={saveEdit} className="!text-current">
                  <Check size={16} />
                </IconButton>
              </div>
            </div>
          ) : (
            renderContent()
          )}

          <div
            className={cn(
              "mt-1.5 flex items-end justify-between gap-3",
              message.type === "sticker" && "rounded-full bg-surface/90 px-2 py-1 text-ink shadow-sm",
            )}
          >
            <div className="flex flex-wrap gap-1">
              {Object.entries(reactionNames).map(([emoji, names]) => (
                <button
                  key={emoji}
                  onClick={() => react(emoji)}
                  title={names.join(", ")}
                  className={cn(
                    "rounded-full px-1.5 py-1 text-xs font-medium leading-none transition",
                    isOwnMessage ? "bg-white/20 hover:bg-white/30" : "bg-surface hover:bg-line",
                    emoji === myReaction && "ring-1 ring-current",
                  )}
                >
                  <ReactionGlyph value={emoji} emojis={customEmojis} /> {names.length}
                </button>
              ))}
            </div>
            <p
              title={tickTitle}
              className={cn(
                "flex shrink-0 items-center gap-1 text-[10.5px] leading-none",
                isOwnMessage && message.type !== "sticker" ? "text-on-accent/70" : "text-faint",
              )}
            >
              {isStarred && <Star size={11} className="fill-warn text-warn" />}
              {isPinned && <Pin size={11} className="rotate-45" />}
              {message.expiresAt && <Timer size={11} title="Disappearing message" />}
              {message.isEdited && <span>edited ·</span>}
              {timeLabel}
              {isOwnMessage && (isRead ? <CheckCheck size={14} /> : <Check size={14} />)}
            </p>
          </div>
        </div>

        {isOwnMessage && (
          <div className="hidden w-10 shrink-0 sm:block">
            {message.showAvatar !== false && (
              <Avatar src={currentUser?.avatar} name={currentUser?.username} size={36} />
            )}
          </div>
        )}
        {!isOwnMessage && optionsButton}
      </div>

      {!inThread && message.replyCount > 0 && (
        <button
          type="button"
          onClick={() => onOpenThread?.(message)}
          className={cn(
            "mb-2 flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold text-accent hover:bg-accent/10",
            isOwnMessage ? "ml-auto mr-0 sm:mr-12" : "ml-11 sm:ml-12",
          )}
        >
          <MessageSquareText size={14} />
          {message.replyCount} {message.replyCount === 1 ? "reply" : "replies"}
          {message.lastReplyAt && (
            <span className="font-normal text-muted">
              last {new Date(message.lastReplyAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
        </button>
      )}

      <Menu
        open={Boolean(menuAnchor)}
        anchorEl={menuAnchor}
        onClose={() => setMenuAnchor(null)}
        placement={isOwnMessage ? "bottom-end" : "bottom-start"}
      >
        <div className="flex justify-between gap-1 px-1.5 pb-1.5 pt-1">
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => react(emoji)}
              aria-label={`React ${emoji}`}
              className={cn(
                "grid h-10 w-10 place-items-center rounded-full text-xl transition hover:scale-125 hover:bg-elevated",
                emoji === myReaction && "bg-accent/15",
              )}
            >
              {emoji}
            </button>
          ))}
          <button
            onClick={() => {
              setMenuAnchor(null);
              setPickerOpen(true);
            }}
            aria-label="More emoji"
            className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-elevated"
          >
            <Plus size={18} />
          </button>
        </div>
        <MenuDivider />
        {onReply && (
          <MenuItem icon={<Reply size={17} />} onClick={() => onReply(message)}>
            Reply
          </MenuItem>
        )}
        {!inThread && onOpenThread && (
          <MenuItem icon={<MessageSquareText size={17} />} onClick={() => onOpenThread(message)}>
            Reply in thread
          </MenuItem>
        )}
        {onRemind && (
          <MenuItem icon={<BellRing size={17} />} onClick={() => onRemind(message)}>
            Remind me…
          </MenuItem>
        )}
        {!inThread && !isOwnMessage && onMarkUnread && (
          <MenuItem icon={<MailOpen size={17} />} onClick={() => onMarkUnread(message)}>
            Mark unread from here
          </MenuItem>
        )}
        {!inThread && onStartSelect && (
          <MenuItem icon={<CheckSquare size={17} />} onClick={() => onStartSelect(message)}>
            Select messages
          </MenuItem>
        )}
        <MenuItem icon={<Star size={17} />} onClick={() => dispatch(toggleStarMessage(message._id))}>
          {isStarred ? "Unstar" : "Star message"}
        </MenuItem>
        {(!message.type || message.type === "text") && message.content && (
          <MenuItem icon={<Languages size={17} />} onClick={() => handleTranslate("en")}>
            {translating ? "Translating…" : "Translate"}
          </MenuItem>
        )}
        {!inThread && (!isGroup || isAdmin) && (
          <MenuItem icon={<Pin size={17} />} onClick={() => onTogglePin?.(message._id)}>
            {isPinned ? "Unpin" : "Pin in chat"}
          </MenuItem>
        )}
        {isOwnMessage && onShowReadBy && (
          <MenuItem icon={<Info size={17} />} onClick={() => onShowReadBy?.(message)}>
            {isGroup ? "Read by…" : "Message info"}
          </MenuItem>
        )}
        <MenuItem icon={<Forward size={17} />} onClick={() => setForwardOpen(true)}>
          Forward
        </MenuItem>
        {message.reactions?.length > 0 && (
          <MenuItem icon={<Smile size={17} />} onClick={() => setReactionsOpen(true)}>
            Who reacted
          </MenuItem>
        )}
        {myReaction && (
          <MenuItem icon={<Smile size={17} />} onClick={() => dispatch(removeReaction(message._id))}>
            Remove my reaction
          </MenuItem>
        )}
        {isOwnMessage && message.type === "text" && (
          <MenuItem
            icon={<Pencil size={17} />}
            onClick={() => {
              setEditContent(message.content || "");
              setIsEditing(true);
            }}
          >
            Edit
          </MenuItem>
        )}
        {!isOwnMessage && onReportMessage && (
          <MenuItem icon={<Flag size={17} />} onClick={() => onReportMessage?.(message)}>
            Report message
          </MenuItem>
        )}
        <MenuItem icon={<Trash2 size={17} />} danger onClick={() => setDeleteOpen(true)}>
          Delete
        </MenuItem>
      </Menu>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete message?"
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setDeleteOpen(false);
                dispatch(deleteMessage(message._id, "me"));
              }}
            >
              Delete for me
            </Button>
            {isOwnMessage && (
              <Button
                variant="danger"
                onClick={() => {
                  setDeleteOpen(false);
                  dispatch(deleteMessage(message._id, "everyone"));
                }}
              >
                Delete for everyone
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm text-muted">
          {isOwnMessage
            ? "Choose whether to remove this message only from your view or for everyone in the chat."
            : "This removes the message from your view only. Other participants still see it."}
        </p>
      </Modal>

      <Popover
        open={pickerOpen}
        anchorEl={rowRef.current}
        onClose={() => setPickerOpen(false)}
        placement={isOwnMessage ? "bottom-end" : "bottom-start"}
      >
        <div className="w-[320px] max-w-[92vw] p-1">
          <EmojiPicker
            customEmojis={customEmojis}
            onPick={(emoji) => {
              setPickerOpen(false);
              react(emoji);
            }}
          />
        </div>
      </Popover>

      <ReactionsModal
        open={reactionsOpen}
        onClose={() => setReactionsOpen(false)}
        reactions={message.reactions}
        members={activeConversation?.members}
        emojis={customEmojis}
      />

      {forwardOpen && (
        <ForwardMessageModal open={forwardOpen} onClose={() => setForwardOpen(false)} onSelect={forwardTo} />
      )}

      {fileUrl && (
        <MediaPreviewModal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          fileUrl={fileUrl}
          fileName={message.fileName}
          fileType={message.type}
          mimeType={message.mimeType}
        />
      )}
    </>
  );
};

export default React.memo(MessageItem);
