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
  deleteMessage,
  forwardMessagesAction,
  removeReaction,
  saveMessageTranscript,
  toggleStarMessage,
  translateMessageAction,
  updateMessage,
} from "../../redux/actions/chatActions";
import { downloadFile } from "../../utils/downloadUtils";
import { Avatar, Button, IconButton, Menu, MenuDivider, MenuItem, Modal, Popover, cn } from "../ui";
import EmojiPicker from "./EmojiPicker";
import ReactionsModal, { ReactionGlyph } from "./ReactionsModal";
import useCustomEmojis from "../../hooks/useCustomEmojis";
import { renderRichText } from "../../utils/richText";
import MediaPreviewModal from "./MediaPreviewModal";
import ForwardMessageModal from "./ForwardMessageModal";
import PollView from "./PollView";
import VoicePlayer from "./VoicePlayer";
import { useTranslation } from "../../i18n";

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
        isOwnMessage ? "border-line bg-surface/80" : "border-line bg-surface",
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
  const { t } = useTranslation();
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
      .catch(() => { });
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
      label={t("msg.download")}
      onClick={(e) => {
        e.stopPropagation();
        handleDownload();
      }}
      className="absolute bottom-2 right-2 opacity-0 transition-opacity group-hover/img:opacity-100 focus-visible:opacity-100"
    >
      <Download size={15} />
    </IconButton>
  );

  const renderContent = () => {
    switch (message.type) {
      case "image":
      case "gif":
        if (!fileUrl) return <p className="text-sm opacity-70">{t("msg.imageUnavailable")}</p>;
        return (
          <div
            role="button"
            tabIndex={0}
            onClick={() => setPreviewOpen(true)}
            onKeyDown={(e) => e.key === "Enter" && setPreviewOpen(true)}
            aria-label={`Preview ${message.fileName || "image"}`}
            className="group/img relative block max-w-[min(320px,70vw)] cursor-zoom-in overflow-hidden rounded-xl"
          >
            <img
              src={fileUrl}
              alt={message.fileName || t("msg.attachment")}
              loading="lazy"
              className="block max-h-80 w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.015]"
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

      case "poll":
        return <PollView message={message} isOwnMessage={isOwnMessage} isAdmin={isAdmin} />;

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
              isOwnMessage ? "bg-surface/75" : "bg-surface",
            )}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-danger/15 text-danger">
              <MapPin size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{loc.label || t("msg.sharedLocation")}</p>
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
              isOwnMessage ? "bg-surface/75" : "bg-surface",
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
                label={t("msg.messageContact")}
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
        if (!fileUrl) return <p className="text-sm opacity-70">{t("msg.videoUnavailable")}</p>;
        return (
          <video
            src={fileUrl}
            controls
            preload="metadata"
            className="max-h-80 max-w-[min(320px,70vw)] rounded-xl bg-black"
          />
        );

      case "audio":
        if (!fileUrl) return <p className="text-sm opacity-70">{t("msg.audioUnavailable")}</p>;
        return (
          <VoicePlayer
            src={fileUrl}
            seed={message._id}
            own={false}
            messageId={message._id}
            transcript={message.transcript}
            onSaveTranscript={(text) => dispatch(saveMessageTranscript(message._id, text))}
          />
        );

      case "file": {
        if (!fileUrl) return <p className="text-sm opacity-70">{t("msg.fileUnavailable")}</p>;
        const isPDF = message.mimeType === "application/pdf";
        return (
          <div
            className={cn(
              "flex w-[min(300px,68vw)] items-center gap-3 rounded-xl p-2.5",
              isOwnMessage ? "bg-surface/75" : "bg-canvas",
            )}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
              <FileText size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{message.fileName || t("msg.file")}</p>
              <p className="text-xs opacity-70">{formatBytes(message.fileSize)}</p>
            </div>
            {isPDF && (
              <IconButton size="sm" label={t("msg.previewPdf")} onClick={() => setPreviewOpen(true)} className="!text-current">
                <Eye size={17} />
              </IconButton>
            )}
            <IconButton size="sm" label={t("msg.downloadFile")} onClick={handleDownload} className="!text-current">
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
            <p className="whitespace-pre-wrap break-words text-[14px] leading-snug">
              {renderRichText(message.content || "", {
                currentUsername: currentUser?.username,
                isOwn: isOwnMessage,
                emojis: customEmojis,
              })}
            </p>
            {lazyPreview && <LinkPreviewCard preview={lazyPreview} isOwnMessage={isOwnMessage} />}
            {translated && (
              <div className="mt-2 rounded-xl border border-line bg-surface px-2.5 py-2 text-xs text-ink">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <select
                    aria-label={t("msg.translationLanguage")}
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
                    aria-label={t("msg.closeTranslation")}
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
    t("msg.someone");
  // emoji -> names of the people who used it
  const reactionNames = (message.reactions || []).reduce((acc, r) => {
    if (r.emoji) (acc[r.emoji] = acc[r.emoji] || []).push(nameOf(r.user));
    return acc;
  }, {});

  const optionsButton = (
    <IconButton
      size="sm"
      label={t("msg.options")}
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
            aria-label={t("msg.select")}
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
            "relative min-w-[84px] max-w-[84%] rounded-2xl sm:max-w-[72%] md:max-w-[64%]",
            message.type === "sticker"
              ? "bg-transparent p-0"
              : message.type === "image" || message.type === "gif"
                ? cn(
                    "p-1.5",
                    isOwnMessage
                      ? "rounded-br-[6px] bg-accent/18 text-ink ring-1 ring-accent/30 dark:bg-accent/15 dark:ring-accent/25"
                      : "rounded-bl-[6px] bg-elevated text-ink ring-1 ring-line/60 dark:ring-0",
                  )
                : cn(
                    "px-3 py-1.5",
                    isOwnMessage
                      ? "rounded-br-[6px] bg-accent/18 text-ink ring-1 ring-accent/30 dark:bg-accent/15 dark:ring-accent/25"
                      : "rounded-bl-[6px] bg-elevated text-ink ring-1 ring-line/60 dark:ring-0",
                  ),
          )}
        >
          {!isOwnMessage && isGroup && !message.isForwarded && message.showAvatar !== false && (
            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-accent">
              {message.botName || message.sender?.username}
              {message.botName && (
                <span className="rounded bg-accent/15 px-1 text-[9px] font-bold uppercase">{t("msg.bot")}</span>
              )}
            </p>
          )}

          {message.isForwarded && (
            <p className="mb-1.5 flex items-center gap-1 text-xs italic opacity-75">
              <Forward size={12} />
              {t("msg.forwardedFrom")} {message.originalSender?.username || "someone"}
            </p>
          )}

          {message.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage?.(message.replyTo._id)}
              className={cn(
                "mb-2 block w-full rounded-xl border-l-4 px-2.5 py-1.5 text-left text-xs transition",
                isOwnMessage
                  ? "border-accent bg-surface/60 hover:bg-surface"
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
                className="w-full resize-none rounded-lg border border-line bg-surface/80 p-2 text-[15px] text-ink outline-none"
                aria-label={t("msg.editMessage")}
              />
              <div className="flex justify-end gap-1">
                <IconButton size="sm" label={t("msg.cancelEdit")} onClick={() => setIsEditing(false)} className="!text-current">
                  <X size={16} />
                </IconButton>
                <IconButton size="sm" label={t("msg.saveEdit")} onClick={saveEdit} className="!text-current">
                  <Check size={16} />
                </IconButton>
              </div>
            </div>
          ) : (
            renderContent()
          )}

          <div
            className={cn(
              "mt-0.5 flex items-end justify-between gap-2.5",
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
                    isOwnMessage ? "bg-surface/80 hover:bg-surface" : "bg-surface hover:bg-line",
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
                isOwnMessage && message.type !== "sticker" ? "text-muted" : "text-faint",
              )}
            >
              {isStarred && <Star size={11} className="fill-warn text-warn" />}
              {isPinned && <Pin size={11} className="rotate-45" />}
              {message.expiresAt && <Timer size={11} title={t("msg.disappearing")} />}
              {message.isEdited && <span>{t("msg.edited")}</span>}
              {timeLabel}
              {isOwnMessage &&
                (isRead ? <CheckCheck size={14} className="text-accent" /> : <Check size={14} />)}
            </p>
          </div>
        </div>

        {!isOwnMessage && optionsButton}
      </div>

      {!inThread && message.replyCount > 0 && (
        <button
          type="button"
          onClick={() => onOpenThread?.(message)}
          className={cn(
            "mb-2 flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold text-accent hover:bg-accent/10",
            isOwnMessage ? "ml-auto mr-0" : "ml-11 sm:ml-12",
          )}
        >
          <MessageSquareText size={14} />
          {message.replyCount === 1 ? t("msg.oneReply") : t("msg.replies", { count: message.replyCount })}
          {message.lastReplyAt && (
            <span className="font-normal text-muted">
              {t("msg.lastReply", {
                time: new Date(message.lastReplyAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              })}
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
            aria-label={t("msg.moreEmoji")}
            className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-elevated"
          >
            <Plus size={18} />
          </button>
        </div>
        <MenuDivider />
        {onReply && (
          <MenuItem icon={<Reply size={17} />} onClick={() => onReply(message)}>
            {t("msg.reply")}
          </MenuItem>
        )}
        {!inThread && onOpenThread && (
          <MenuItem icon={<MessageSquareText size={17} />} onClick={() => onOpenThread(message)}>
            {t("msg.replyInThread")}
          </MenuItem>
        )}
        {onRemind && (
          <MenuItem icon={<BellRing size={17} />} onClick={() => onRemind(message)}>
            {t("msg.remindMe")}
          </MenuItem>
        )}
        {!inThread && !isOwnMessage && onMarkUnread && (
          <MenuItem icon={<MailOpen size={17} />} onClick={() => onMarkUnread(message)}>
            {t("msg.markUnread")}
          </MenuItem>
        )}
        {!inThread && onStartSelect && (
          <MenuItem icon={<CheckSquare size={17} />} onClick={() => onStartSelect(message)}>
            {t("msg.selectMessages")}
          </MenuItem>
        )}
        <MenuItem icon={<Star size={17} />} onClick={() => dispatch(toggleStarMessage(message._id))}>
          {isStarred ? t("msg.unstar") : t("msg.star")}
        </MenuItem>
        {(!message.type || message.type === "text") && message.content && (
          <MenuItem icon={<Languages size={17} />} onClick={() => handleTranslate("en")}>
            {translating ? t("msg.translating") : t("msg.translate")}
          </MenuItem>
        )}
        {!inThread && (!isGroup || isAdmin) && (
          <MenuItem icon={<Pin size={17} />} onClick={() => onTogglePin?.(message._id)}>
            {isPinned ? t("msg.unpin") : t("msg.pin")}
          </MenuItem>
        )}
        {isOwnMessage && onShowReadBy && (
          <MenuItem icon={<Info size={17} />} onClick={() => onShowReadBy?.(message)}>
            {isGroup ? t("msg.readBy") : t("msg.info")}
          </MenuItem>
        )}
        <MenuItem icon={<Forward size={17} />} onClick={() => setForwardOpen(true)}>
          {t("msg.forward")}
        </MenuItem>
        {message.reactions?.length > 0 && (
          <MenuItem icon={<Smile size={17} />} onClick={() => setReactionsOpen(true)}>
            {t("msg.whoReacted")}
          </MenuItem>
        )}
        {myReaction && (
          <MenuItem icon={<Smile size={17} />} onClick={() => dispatch(removeReaction(message._id))}>
            {t("msg.removeReaction")}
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
            {t("msg.edit")}
          </MenuItem>
        )}
        {!isOwnMessage && onReportMessage && (
          <MenuItem icon={<Flag size={17} />} onClick={() => onReportMessage?.(message)}>
            {t("msg.report")}
          </MenuItem>
        )}
        <MenuItem icon={<Trash2 size={17} />} danger onClick={() => setDeleteOpen(true)}>
          {t("msg.delete")}
        </MenuItem>
      </Menu>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t("msg.deleteTitle")}
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setDeleteOpen(false);
                dispatch(deleteMessage(message._id, "me"));
              }}
            >
              {t("chat.deleteForMe")}
            </Button>
            {isOwnMessage && (
              <Button
                variant="danger"
                onClick={() => {
                  setDeleteOpen(false);
                  dispatch(deleteMessage(message._id, "everyone"));
                }}
              >
                {t("chat.deleteForEveryone")}
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm text-muted">
          {isOwnMessage
            ? t("msg.deleteChoose")
            : t("msg.deleteMineOnly")}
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
