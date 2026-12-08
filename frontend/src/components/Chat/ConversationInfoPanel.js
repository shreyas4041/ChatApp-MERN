import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  AtSign,
  Ban,
  ChevronDown,
  ChevronUp,
  FileText,
  Flag,
  Image as ImageIcon,
  Link2,
  Mail,
  Mic,
  Music,
  UserPlus,
  Video,
  X,
} from "lucide-react";
import { fetchSharedMedia } from "../../redux/actions/chatActions";
import { API_URL } from "../../api";
import { Avatar, Button, IconButton, cn } from "../ui";
import ReportUserModal from "../Safety/ReportUserModal";
import GroupDetails from "./GroupDetails";
import AddMemberModal from "./AddMemberModal";
import { ChannelNotesTasks, ChannelNotificationsForm } from "./ChannelNotesTasks";

const fileUrl = (path) => `${API_URL?.replace("/api", "") || ""}${path}`;

const SECTIONS = [
  { key: "photos", icon: ImageIcon, color: "text-sky-400", one: "photo", many: "photos" },
  { key: "videos", icon: Video, color: "text-purple-400", one: "video", many: "videos" },
  { key: "files", icon: FileText, color: "text-amber-400", one: "file", many: "files" },
  { key: "audio", icon: Music, color: "text-emerald-400", one: "audio file", many: "audio files" },
  { key: "links", icon: Link2, color: "text-orange-400", one: "shared link", many: "shared links" },
  { key: "voice", icon: Mic, color: "text-rose-400", one: "voice message", many: "voice messages" },
];

const ItemList = ({ sectionKey, items }) => {
  if (sectionKey === "photos") {
    return (
      <div className="grid grid-cols-3 gap-2 pb-2">
        {items.map((item) => (
          <a key={item._id} href={fileUrl(item.fileUrl)} target="_blank" rel="noopener noreferrer">
            <img
              src={fileUrl(item.fileUrl)}
              alt={item.fileName || "Photo"}
              loading="lazy"
              className="aspect-square w-full rounded-xl bg-elevated object-cover transition hover:opacity-85"
            />
          </a>
        ))}
      </div>
    );
  }
  return (
    <ul className="pb-2">
      {items.map((item) => (
        <li key={item._id}>
          <a
            href={sectionKey === "links" ? item.url : fileUrl(item.fileUrl)}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="block truncate rounded-lg px-2 py-1.5 text-xs text-accent hover:bg-elevated"
          >
            {sectionKey === "links"
              ? item.url
              : sectionKey === "voice"
                ? new Date(item.timestamp).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
                : item.fileName || "File"}
          </a>
        </li>
      ))}
    </ul>
  );
};

const SharedFiles = ({ conversationId }) => {
  const dispatch = useDispatch();
  const media = useSelector((state) => state.chat.sharedMedia[conversationId]);
  // Refresh when the newest message changes (a new file may have arrived).
  const lastMessageId = useSelector((state) => state.chat.messages[state.chat.messages.length - 1]?._id);
  const [open, setOpen] = useState("photos");

  useEffect(() => {
    dispatch(fetchSharedMedia(conversationId));
  }, [dispatch, conversationId, lastMessageId]);

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">Files &amp; Media</h3>
      {SECTIONS.map(({ key, icon: Icon, color, one, many }) => {
        const group = media?.[key] || { count: 0, items: [] };
        const expanded = open === key && group.count > 0;
        return (
          <div key={key}>
            <button
              type="button"
              onClick={() => setOpen(expanded ? null : key)}
              disabled={group.count === 0}
              aria-expanded={expanded}
              className="flex w-full items-center gap-3 rounded-xl py-2 text-left text-[13px] text-ink transition hover:text-accent disabled:text-faint disabled:hover:text-faint"
            >
              <Icon size={17} strokeWidth={1.9} className={group.count > 0 ? color : "opacity-60"} />
              <span className="flex-1">
                {group.count.toLocaleString()} {group.count === 1 ? one : many}
              </span>
              {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {expanded && <ItemList sectionKey={key} items={group.items} />}
          </div>
        );
      })}
    </div>
  );
};

const Card = ({ title, right, onClose, children, className }) => (
  <section className={cn("flex min-h-0 flex-col bg-surface p-4 md:rounded-[22px]", className)}>
    <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
      <h2 className="truncate text-lg font-semibold text-ink">{title}</h2>
      <div className="flex items-center gap-2">
        {right}
        {onClose && (
          <IconButton size="sm" label="Close" onClick={onClose}>
            <X size={17} />
          </IconButton>
        )}
      </div>
    </div>
    <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">{children}</div>
  </section>
);

// Right-hand column: "Group Info" + members, or contact details for 1:1 chats.
const ConversationInfoPanel = ({ conversation, currentUser, onClose, onBlockUser, isBlocked }) => {
  const [reportOpen, setReportOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const isGroup = conversation.isGroupChat;
  const other = isGroup ? null : conversation.members?.find((m) => m._id !== currentUser?._id);

  if (isGroup) {
    const adminId = conversation.admin?._id || conversation.admin;
    const isAdmin = adminId === currentUser?._id || (conversation.adminIds || []).includes(currentUser?._id);
    return (
      <GroupInfoView
        conversation={conversation}
        currentUser={currentUser}
        isAdmin={isAdmin}
        adminId={adminId}
        addOpen={addOpen}
        setAddOpen={setAddOpen}
        onClose={onClose}
      />
    );
  }

  const fullName = [other?.firstName, other?.lastName].filter(Boolean).join(" ") || other?.username;

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5">
      <Card title="Contact Info" onClose={onClose} className="flex-1">
        <div className="mb-5 flex flex-col items-center text-center">
          <Avatar src={other?.avatar} name={fullName} size={88} />
          <p className="mt-3 text-base font-semibold text-ink">{fullName}</p>
          <p className={cn("text-xs", other?.online ? "text-success" : "text-muted")}>
            {other?.online ? "online" : "offline"}
          </p>
          {(other?.status?.text || other?.status?.emoji) && (
            <p className="mt-2 break-words rounded-2xl bg-elevated px-3 py-1.5 text-sm text-ink">
              {other.status.emoji} {other.status.text}
            </p>
          )}
        </div>
        <div className="mb-5 space-y-2 text-[13px] text-ink">
          <p className="flex items-center gap-3">
            <AtSign size={16} className="shrink-0 text-muted" /> {other?.username}
          </p>
          {other?.email && (
            <p className="flex items-center gap-3 break-all">
              <Mail size={16} className="shrink-0 text-muted" /> {other.email}
            </p>
          )}
        </div>
        <SharedFiles conversationId={conversation._id} />
        <Button
          fullWidth
          size="sm"
          variant={isBlocked ? "outline" : "danger-soft"}
          startIcon={<Ban size={15} />}
          onClick={onBlockUser}
          className="mt-4"
        >
          {isBlocked ? "Unblock user" : "Block user"}
        </Button>
        <Button
          fullWidth
          size="sm"
          variant="ghost"
          startIcon={<Flag size={15} />}
          onClick={() => setReportOpen(true)}
          className="mt-2 text-muted hover:text-danger"
        >
          Report user
        </Button>
      </Card>
      <ReportUserModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        reportedUser={other}
        conversationId={conversation._id}
      />
    </div>
  );
};

const GroupInfoView = ({
  conversation,
  currentUser,
  isAdmin,
  adminId,
  addOpen,
  setAddOpen,
  onClose,
}) => {
  const [tab, setTab] = useState("overview");
  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5">
      <Card title={conversation.isChannel ? "Channel Info" : "Group Info"} onClose={onClose} className="max-h-[60%]">
        <div className="mb-3 flex gap-1 rounded-xl bg-elevated p-1 text-xs">
          {[
            ["overview", "Overview"],
            ["notes", "Notes & Tasks"],
            ["alerts", "Alerts"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                "flex-1 rounded-lg px-2 py-1.5 font-medium transition",
                tab === key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "overview" && (
          <>
            <GroupDetails conversation={conversation} canEdit={false} />
            <SharedFiles conversationId={conversation._id} />
          </>
        )}
        {tab === "notes" && <ChannelNotesTasks conversation={conversation} />}
        {tab === "alerts" && <ChannelNotificationsForm conversation={conversation} />}
      </Card>
      <Card
        title={`${conversation.members.length} members`}
        right={
          <span className="text-xs font-medium text-success">
            {conversation.members.filter((m) => m.online).length} online
          </span>
        }
        className="flex-1 !bg-elevated"
      >
        {isAdmin && !conversation.archivedAt && (
          <Button
            fullWidth
            size="sm"
            startIcon={<UserPlus size={15} />}
            onClick={() => setAddOpen(true)}
            className="mb-2"
          >
            Add people
          </Button>
        )}
        <ul className="flex flex-col gap-1">
          {conversation.members.map((member) => (
            <li key={member._id} className="flex items-center gap-3 rounded-xl py-1.5">
              <Avatar
                src={member.avatar}
                name={member.username}
                size={36}
                presence={member.online ? "online" : "offline"}
              />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                {member._id === currentUser?._id ? "You" : member.username}
              </span>
              {(conversation.guestMemberIds || []).includes(member._id) && (
                <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted ring-1 ring-line">
                  guest
                </span>
              )}
              {member._id === adminId && <span className="text-xs text-muted">admin</span>}
            </li>
          ))}
        </ul>
      </Card>
      <AddMemberModal open={addOpen} onClose={() => setAddOpen(false)} conversation={conversation} />
    </div>
  );
};

export default ConversationInfoPanel;
