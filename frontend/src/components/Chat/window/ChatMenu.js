import React from "react";
import { useDispatch } from "react-redux";
import {
  AtSign,
  Ban,
  Bell,
  BellOff,
  Clock,
  Download,
  Flag,
  Image as ImageIcon,
  Info,
  Settings,
  Star,
  Timer,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import {
  exportChat,
  muteConversation,
  setDisappearingDuration,
  setNotifyLevel,
} from "../../../redux/actions/chatActions";
import { titleOf } from "../../../utils/chat";
import { useTranslation } from "../../../i18n";
import { Menu, MenuDivider, MenuItem, cn } from "../../ui";

const DISAPPEARING_OPTIONS = [
  [0, "chat.off"],
  [30, "chat.sec30"],
  [300, "chat.min5"],
  [3600, "chat.hour1"],
  [86400, "chat.hours24"],
  [604800, "chat.days7"],
];

const NOTIFY_OPTIONS = [
  ["all", "chat.notifyAll", "chat.notifyEvery"],
  ["mentions", "chat.notifyMentions", "chat.notifyMentionsOnly"],
  ["off", "chat.notifyNone", "chat.notifyNothing"],
];

const SectionTitle = ({ children }) => (
  <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">{children}</p>
);

const Segmented = ({ options, value, onChange }) => (
  <div className="grid grid-cols-3 gap-1 rounded-xl bg-elevated p-1 text-[11px]">
    {options.map(([key, label]) => (
      <button
        key={key}
        type="button"
        onClick={() => onChange(key)}
        className={cn(
          "rounded-lg py-1 font-medium transition",
          value === key ? "bg-accent text-on-accent shadow-sm" : "text-muted hover:text-ink",
        )}
      >
        {label}
      </button>
    ))}
  </div>
);

const ChatMenu = ({
  anchorEl,
  onClose,
  conversation,
  currentUser,
  other,
  isGroup,
  isChannel,
  isSaved,
  isGroupAdmin,
  archived,
  otherBlockedByMe,
  onToggleInfo,
  onBlockToggle,
  onOpen,
}) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const notifyLevel = conversation.notifyLevel || "all";
  const duration = conversation.disappearingDuration || 0;
  const isDirect = !isGroup && !isSaved;
  const exportAs = (format) =>
    dispatch(exportChat(conversation._id, format, titleOf(conversation, currentUser._id)));

  return (
    <Menu open={Boolean(anchorEl)} anchorEl={anchorEl} onClose={onClose} className="w-72">
      <SectionTitle>
        {isChannel ? t("chat.menuChannel") : isGroup ? t("chat.menuGroup") : t("chat.menuChat")}
      </SectionTitle>
      <MenuItem icon={<Info size={17} />} onClick={() => onToggleInfo?.()}>
        {isGroup || isSaved ? t("chat.filesAndMembers") : t("chat.contactInfo")}
      </MenuItem>
      {isGroupAdmin && !archived && (
        <MenuItem icon={<UserPlus size={17} />} onClick={() => onOpen("addPeople")}>
          {t("chat.addPeople")}
        </MenuItem>
      )}
      {isGroup && (
        <MenuItem
          icon={isChannel ? <Settings size={17} /> : <Users size={17} />}
          onClick={() => onOpen("groupInfo")}
        >
          {isChannel ? t("chat.channelSettings") : t("chat.manageGroup")}
        </MenuItem>
      )}

      <MenuDivider />
      <SectionTitle>{t("chat.notificationsPrivacy")}</SectionTitle>
      {isGroup && (
        <div className="px-3 py-1.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-medium text-ink">
              <AtSign size={15} className="text-muted" /> {t("chat.notify")}
            </span>
            <span className="text-[11px] font-medium text-accent">
              {t((NOTIFY_OPTIONS.find(([key]) => key === notifyLevel) || NOTIFY_OPTIONS[0])[2])}
            </span>
          </div>
          <Segmented
            options={NOTIFY_OPTIONS.map(([key, label]) => [key, t(label)])}
            value={notifyLevel}
            onChange={(level) => dispatch(setNotifyLevel(conversation._id, level))}
          />
        </div>
      )}
      {(!isGroup || isGroupAdmin) && (
        <div className="px-3 py-1.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-medium text-ink">
              <Timer size={15} className="text-muted" /> {t("chat.disappearing")}
            </span>
            <span className="text-[11px] text-muted">
              {t((DISAPPEARING_OPTIONS.find(([seconds]) => seconds === duration) || DISAPPEARING_OPTIONS[0])[1])}
            </span>
          </div>
          <Segmented
            options={DISAPPEARING_OPTIONS.map(([seconds, label]) => [seconds, t(label)])}
            value={duration}
            onChange={(seconds) => dispatch(setDisappearingDuration(conversation._id, seconds))}
          />
        </div>
      )}
      {!isSaved && (
        <MenuItem
          icon={conversation.isMuted ? <Bell size={17} /> : <BellOff size={17} />}
          onClick={() => dispatch(muteConversation(conversation._id, !conversation.isMuted))}
        >
          <span className="flex flex-1 items-center justify-between">
            <span>{conversation.isMuted ? t("chat.unmute") : t("chat.mute")}</span>
            <span className="text-[11px] text-muted">{conversation.isMuted ? t("chat.on") : t("chat.off")}</span>
          </span>
        </MenuItem>
      )}
      <MenuItem icon={<Star size={17} />} onClick={() => onOpen("starred")}>
        {t("chat.starred")}
      </MenuItem>
      <MenuItem icon={<Clock size={17} />} onClick={() => onOpen("schedule", { text: "" })}>
        {t("chat.scheduled")}
      </MenuItem>

      <MenuDivider />
      <SectionTitle>{t("chat.customData")}</SectionTitle>
      <MenuItem icon={<ImageIcon size={17} />} onClick={() => onOpen("wallpaper")}>
        <span className="flex flex-1 items-center justify-between">
          <span>{t("chat.wallpaper")}</span>
          {conversation.wallpaper && (
            <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] capitalize text-muted">
              {conversation.wallpaper}
            </span>
          )}
        </span>
      </MenuItem>
      <MenuItem icon={<Download size={17} />} onClick={() => exportAs("txt")}>
        {t("chat.exportText")}
      </MenuItem>
      <MenuItem icon={<Download size={17} />} onClick={() => exportAs("json")}>
        {t("chat.exportJson")}
      </MenuItem>

      <MenuDivider />
      <MenuItem icon={<Trash2 size={17} />} danger onClick={() => onOpen("clear")}>
        {t("chat.clearChat")}
      </MenuItem>
      {isDirect && (
        <>
          <MenuItem icon={<Ban size={17} />} danger onClick={onBlockToggle}>
            {otherBlockedByMe ? t("chat.unblockUser") : t("chat.blockUser")}
          </MenuItem>
          <MenuItem icon={<Flag size={17} />} danger onClick={() => onOpen("report", { user: other })}>
            {t("chat.reportUser")}
          </MenuItem>
        </>
      )}
      <MenuDivider />
      <MenuItem icon={<Ban size={17} />} onClick={() => onOpen("blockedUsers")}>
        {t("chat.blockedUsers")}
      </MenuItem>
    </Menu>
  );
};

export default ChatMenu;
