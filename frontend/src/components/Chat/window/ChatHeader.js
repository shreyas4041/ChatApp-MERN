import React, { useState } from "react";
import {
  Archive,
  ArrowLeft,
  BellOff,
  Bookmark,
  Hash,
  Headphones,
  Lock,
  MoreVertical,
  Phone,
  Search,
  Timer,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import { useTranslation } from "../../../i18n";
import { Avatar, Chip, IconButton } from "../../ui";
import ChatMenu from "./ChatMenu";

const Presence = ({ other, t }) => (
  <span className={other.online ? "text-success" : "text-muted"}>
    {other.online
      ? t("chat.online")
      : other.lastSeen
        ? t("chat.lastSeen", {
            time: new Date(other.lastSeen).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          })
        : t("chat.offline")}
    {other.status?.text || other.status?.emoji ? (
      <span className="text-muted">
        {" · "}
        {other.status.emoji} {other.status.text}
      </span>
    ) : null}
  </span>
);

const ChatHeader = (props) => {
  const {
    conversation,
    other,
    title,
    isGroup,
    isChannel,
    isSaved,
    isGroupAdmin,
    isBlocked,
    archived,
    typingNames,
    onlineCount,
    onBack,
    onToggleInfo,
    searchOpen,
    onToggleSearch,
    onHuddle,
    onCall,
    callDisabled,
    onOpen,
  } = props;
  const { t } = useTranslation();
  const [menuAnchor, setMenuAnchor] = useState(null);

  let subtitle = null;
  if (typingNames.length > 0) {
    subtitle = (
      <span className="font-medium text-accent">
        {t(typingNames.length === 1 ? "chat.isTyping" : "chat.areTyping", { names: typingNames.join(", ") })}
      </span>
    );
  } else if (isSaved) {
    subtitle = <span className="text-muted">{t("chat.savedHint")}</span>;
  } else if (isGroup) {
    subtitle = (
      <span className="text-muted">
        {t("chat.membersOnline", { members: conversation.members.length, online: onlineCount })}
        {conversation.topic && ` · ${conversation.topic}`}
      </span>
    );
  } else if (other) {
    subtitle = <Presence other={other} t={t} />;
  }

  return (
    <header className="safe-top flex shrink-0 items-center gap-0.5 px-2 py-2.5 sm:px-5 sm:py-3.5">
      {onBack && (
        <IconButton label={t("chat.backToChats")} onClick={onBack} className="-ml-1">
          <ArrowLeft size={21} />
        </IconButton>
      )}

      <button
        onClick={() => onToggleInfo?.()}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-1 text-left"
        aria-label={t("chat.openInfo")}
      >
        {onBack &&
          (isSaved ? (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
              <Bookmark size={18} />
            </span>
          ) : isGroup ? (
            <Avatar src={conversation.groupAvatar} name={title} size={40} icon={<Users size={18} />} />
          ) : (
            <Avatar src={other?.avatar} name={title} size={40} />
          ))}
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            {isChannel &&
              (conversation.visibility === "private" ? (
                <Lock size={17} className="shrink-0 text-muted" />
              ) : (
                <Hash size={18} className="shrink-0 text-muted" />
              ))}
            <span className="truncate text-lg font-semibold tracking-tight text-ink sm:text-[22px]">{title}</span>
            {archived && <Archive size={14} className="shrink-0 text-muted" />}
            {conversation.isMuted && (
              <BellOff size={14} className="shrink-0 text-muted" title={t("chat.mutedTitle")} />
            )}
            {conversation.disappearingDuration > 0 && (
              <Timer size={14} className="shrink-0 text-accent" title={t("chat.disappearingOn")} />
            )}
            {isBlocked && (
              <Chip className="!h-5 !bg-danger/10 !px-2 text-[11px] !text-danger">{t("chat.blockedChip")}</Chip>
            )}
          </span>
          <span className="block truncate text-xs">{subtitle}</span>
        </span>
      </button>

      <IconButton label={t("chat.searchInChat")} active={searchOpen} onClick={onToggleSearch}>
        <Search size={20} strokeWidth={1.8} />
      </IconButton>
      {isGroupAdmin && !archived && (
        <IconButton label={t("chat.addPeople")} className="hidden sm:inline-flex" onClick={() => onOpen("addPeople")}>
          <UserPlus size={20} strokeWidth={1.8} />
        </IconButton>
      )}
      {isChannel ? (
        <button
          type="button"
          onClick={onHuddle}
          disabled={archived}
          title={t("chat.huddleTitle")}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-elevated px-3 text-xs font-semibold text-ink ring-1 ring-line transition hover:bg-surface disabled:opacity-50"
        >
          <Headphones size={16} strokeWidth={1.8} />
          <span className="hidden sm:inline">{t("chat.huddle")}</span>
        </button>
      ) : (
        !isSaved && (
          <>
            <IconButton
              label={isGroup ? t("chat.groupVoiceCall") : t("chat.voiceCall")}
              onClick={() => onCall("audio")}
              disabled={callDisabled}
            >
              <Phone size={20} strokeWidth={1.8} />
            </IconButton>
            <IconButton
              label={isGroup ? t("chat.groupVideoCall") : t("chat.videoCall")}
              onClick={() => onCall("video")}
              disabled={callDisabled}
            >
              <Video size={21} strokeWidth={1.8} />
            </IconButton>
          </>
        )
      )}
      <IconButton label={t("chat.moreOptions")} onClick={(e) => setMenuAnchor(e.currentTarget)}>
        <MoreVertical size={20} strokeWidth={1.8} />
      </IconButton>

      <ChatMenu {...props} anchorEl={menuAnchor} onClose={() => setMenuAnchor(null)} />
    </header>
  );
};

export default ChatHeader;
