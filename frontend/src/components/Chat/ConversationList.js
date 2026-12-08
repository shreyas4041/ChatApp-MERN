import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Archive,
  ArchiveRestore,
  AtSign,
  Bell,
  BellOff,
  ChevronDown,
  ChevronRight,
  Compass,
  Folder,
  FolderPlus,
  Hash,
  Lock,
  MessageSquare,
  MoreVertical,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import api from "../../api";
import { Avatar, Button, Chip, CountBadge, IconButton, Input, Menu, MenuDivider, MenuItem, Modal, Skeleton, cn } from "../ui";
import {
  archiveConversation,
  deleteConversation,
  fetchConversations,
  markConversationAsRead,
  muteConversation,
  pinConversation,
  updateConversationCategory,
} from "../../redux/actions/chatActions";
import { loadLocalDraft } from "../../utils/drafts";
import { useTranslation } from "../../i18n";
import { goToMessage } from "../../redux/actions/threadActions";
import { useNavigate } from "react-router-dom";
import StoriesStrip from "../Stories/StoriesStrip";
import WorkspaceSwitcher from "../Workspace/WorkspaceSwitcher";
import CreateChannelModal from "../Workspace/CreateChannelModal";
import BrowseChannelsModal from "../Workspace/BrowseChannelsModal";
import FoldersModal from "./FoldersModal";
import { APP_NAME } from "../../config/appConfig";

// Used until the user saves folders of their own.
const DEFAULT_FOLDERS = [
  { id: "work", name: "Work", labelKey: "chat.work" },
  { id: "news", name: "News", labelKey: "chat.news" },
  { id: "friends", name: "Friends", labelKey: "chat.friends" },
];

const SECTIONS = [
  { key: "starred", label: "Starred", match: (c) => c.isPinned },
  { key: "channels", label: "Channels", match: (c) => !c.isPinned && c.isChannel },
  { key: "direct", label: "Direct messages", match: (c) => !c.isPinned && !c.isChannel },
];

const SectionHeader = ({ label, collapsed, unread, onToggle, actions }) => (
  <div className="flex items-center gap-1 px-1.5 pb-1 pt-2">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      className="flex flex-1 items-center gap-1 text-left text-[11px] font-semibold uppercase tracking-wider text-muted hover:text-ink"
    >
      {collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
      {label}
      {collapsed && unread > 0 && <CountBadge count={unread} tone="orange" />}
    </button>
    {actions}
  </div>
);

const getOtherMember = (conversation, currentUser) =>
  conversation?.members?.find((m) => m._id !== currentUser?._id) || null;

const formatTimestamp = (timestamp) => {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const RowSkeleton = () => (
  <div className="flex items-center gap-3 px-4 py-3">
    <Skeleton className="h-12 w-12 rounded-full" />
    <div className="flex-1 space-y-2">
      <Skeleton className="h-3.5 w-1/2" />
      <Skeleton className="h-3 w-4/5" />
    </div>
  </div>
);

const ConversationList = ({
  conversations,
  onConversationSelect,
  currentUser,
  activeConversationId,
  onOpenCreateGroupModal,
}) => {
  const dispatch = useDispatch();
  const currentUserId = useSelector((state) => state.auth.user?._id);
  const { t } = useTranslation();
  const { loadingConversations, unreadCounts, listFilter } = useSelector((state) => state.chat);
  const liveUsers = useSelector((state) => state.users.users);
  const call = useSelector((state) => state.call);
  const navigate = useNavigate();
  const savedFolders = useSelector((state) => state.auth.user?.chatFolders);
  const { activeId: workspaceId, huddles } = useSelector((state) => state.workspaces);
  const myRole = useSelector((state) => state.workspaces.list.find((w) => w._id === state.workspaces.activeId)?.myRole);

  const [searchTerm, setSearchTerm] = useState("");
  const [globalResults, setGlobalResults] = useState([]);
  const [searchingMessages, setSearchingMessages] = useState(false);
  const [menu, setMenu] = useState({ anchor: null, id: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [newAnchor, setNewAnchor] = useState(null);
  const [dialog, setDialog] = useState(null); // "channel" | "browse" | "folders"
  const [collapsed, setCollapsed] = useState({});
  const [contextFilter, setContextFilter] = useState("all"); // "all" | "personal" | "workspace"

  const folders = savedFolders?.length ? savedFolders : DEFAULT_FOLDERS;
  const filters = [
    { key: "all", label: t("chat.all"), category: null, archived: false },
    ...folders.map((f) => ({
      key: f.id,
      label: f.labelKey ? t(f.labelKey) : f.name,
      category: f.id,
      archived: false,
    })),
    { key: "archived", label: t("chat.archived"), category: null, archived: true },
  ];
  const activeFilter = listFilter.archived ? "archived" : listFilter.category || "all";
  const menuConversation = conversations.find((c) => c._id === menu.id);
  const closeMenu = () => setMenu({ anchor: null, id: null });

  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) {
      setGlobalResults([]);
      setSearchingMessages(false);
      return;
    }
    setSearchingMessages(true);
    const timer = setTimeout(() => {
      api
        .get(`/messages/search?q=${encodeURIComponent(q)}`)
        .then(({ data }) => setGlobalResults(data || []))
        .catch(() => setGlobalResults([]))
        .finally(() => setSearchingMessages(false));
    }, 280);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const changeFilter = (filter) => {
    setSearchTerm("");
    dispatch(fetchConversations(filter.category, filter.archived));
  };

  const select = (conversation) => {
    onConversationSelect(conversation);
    if (unreadCounts[conversation._id] > 0) {
      dispatch(markConversationAsRead(conversation._id));
    }
  };

  const openMessageMatch = (msg) => dispatch(goToMessage(msg, navigate));

  const display = (conversation) => {
    if (conversation.isGroupChat) {
      return { name: conversation.name || "New group", avatar: conversation.groupAvatar, presence: "offline" };
    }
    const other = getOtherMember(conversation, currentUser);
    const live = liveUsers.find((u) => u._id === other?._id);
    const online = live ? live.online : other?.online;
    const peerInCall =
      (call.isCallInProgress || call.isReceivingCall || call.isMakingCall) &&
      [call.caller?._id, call.callee?._id].includes(other?._id);
    return {
      name: other?.username || "Unknown user",
      avatar: other?.avatar,
      presence: peerInCall ? "busy" : online ? "online" : "offline",
    };
  };

  const filtered = useMemo(() => {
    // Channels belong to one workspace (or to Home), plus single-channel guest memberships.
    const here = conversations.filter((c) => {
      const inContext = !c.isChannel || (c.workspace || null) === (workspaceId || null) || c.isGuest;
      if (!inContext) return false;
      if (contextFilter === "personal") return !c.isChannel;
      if (contextFilter === "workspace") return Boolean(c.isChannel);
      return true;
    });
    const term = searchTerm.trim().toLowerCase();
    if (!term) return here;
    return here.filter((conversation) => {
      const name = conversation.isGroupChat
        ? conversation.name
        : getOtherMember(conversation, currentUser)?.username;
      return name?.toLowerCase().includes(term);
    });
  }, [conversations, searchTerm, currentUser, workspaceId, contextFilter]);

  const previewText = (conversation) => {
    const localDraft = loadLocalDraft(currentUser?._id, conversation._id).text;
    const draft = (localDraft || conversation.draft || "").trim();
    if (draft && conversation._id !== activeConversationId) {
      return { isDraft: true, text: draft };
    }

    const last = conversation.lastMessage;
    if (!last) return { isDraft: false, text: conversation.isChannel ? "No messages yet" : conversation.isGroupChat ? "Group created" : "Say hello 👋" };
    const senderId = last.sender?._id || last.sender;
    const mine = senderId === currentUser?._id;
    const who = last.botName
      ? `${last.botName}: `
      : mine
      ? "You: "
      : conversation.isGroupChat && last.sender?.username
        ? `${last.sender.username}: `
        : "";
    const body =
      last.type && last.type !== "text" && last.type !== "html"
        ? {
            image: "📷 Photo",
            video: "🎬 Video",
            audio: /^voice-message/.test(last.fileName || "") ? "🎤 Voice message" : "🎵 Audio",
            gif: "🎞️ GIF",
            sticker: "✨ Sticker",
            poll: `📊 ${last.poll?.question || "Poll"}`,
            location: `📍 ${last.location?.label || "Location"}`,
            contact: `👤 ${last.sharedContact?.username || "Contact"}`,
          }[last.type] || "📎 File"
        : last.content || "Sent an attachment";
    return { isDraft: false, text: who + body };
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="safe-top px-3 pb-2 pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <WorkspaceSwitcher />
            <div className="flex rounded-lg bg-elevated p-0.5 text-[11px]">
              {[
                ["all", "All"],
                ["personal", "Personal"],
                ["workspace", "Work"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setContextFilter(key)}
                  className={cn(
                    "rounded-md px-2 py-0.5 font-medium transition",
                    contextFilter === key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <IconButton label="New group or channel" tone="accent" onClick={(e) => setNewAnchor(e.currentTarget)}>
            <Plus size={19} />
          </IconButton>
        </div>
        <Input
          placeholder={t("chat.searchPlaceholder")}
          aria-label="Search chats and messages"
          startIcon={<Search size={17} />}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="!h-10 !border-transparent !bg-elevated text-sm"
        />

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {filters.map((filter) => (
            <Chip key={filter.key} active={activeFilter === filter.key} onClick={() => changeFilter(filter)}>
              {filter.label}
            </Chip>
          ))}
          <IconButton size="sm" label="Edit folders" onClick={() => setDialog("folders")}>
            <FolderPlus size={16} />
          </IconButton>
        </div>
      </div>

      <StoriesStrip />
      <button
        type="button"
        onClick={() => navigate("/activity")}
        className="mx-2 mb-1 flex items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left text-sm font-semibold text-ink hover:bg-elevated/60"
      >
        <AtSign size={17} className="text-accent" /> Mentions & threads
      </button>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {loadingConversations && conversations.length === 0 ? (
          [...Array(6)].map((_, i) => <RowSkeleton key={i} />)
        ) : filtered.length === 0 && globalResults.length === 0 && !searchingMessages && (searchTerm.trim() || activeFilter !== "all") ? (
          <p className="px-6 py-14 text-center text-sm text-muted">
            {searchTerm.trim()
              ? "No chats or messages match your search."
              : activeFilter === "archived"
                ? "No archived chats."
                : "No chats in this folder yet."}
          </p>
        ) : (
          <>
            {!searchTerm.trim() && activeFilter === "all" && conversations.length === 0 && (
              <p className="px-6 py-6 text-center text-sm text-muted">
                No conversations yet. Add a friend from People to start chatting.
              </p>
            )}
            {SECTIONS.map((section) => {
              const rows = filtered.filter(section.match);
              const isChannels = section.key === "channels";
              // Channels keeps its header even when empty, for the add buttons.
              if (!rows.length && !(isChannels && !searchTerm.trim() && activeFilter === "all")) return null;
              const hidden = collapsed[section.key] && !searchTerm.trim();
              return (
                <div key={section.key}>
                  <SectionHeader
                    label={section.label}
                    collapsed={hidden}
                    unread={rows.reduce((sum, c) => sum + (unreadCounts[c._id] || 0), 0)}
                    onToggle={() => setCollapsed((v) => ({ ...v, [section.key]: !v[section.key] }))}
                    actions={
                      isChannels && (
                        <>
                          <IconButton size="sm" label="Browse channels" onClick={() => setDialog("browse")}>
                            <Compass size={15} />
                          </IconButton>
                          {myRole !== "guest" && (
                            <IconButton size="sm" label="Create channel" onClick={() => setDialog("channel")}>
                              <Plus size={16} />
                            </IconButton>
                          )}
                        </>
                      )
                    }
                  />
                  {!hidden && rows.map((conversation) => {
              const { name, avatar, presence } = display(conversation);
              const unread = unreadCounts[conversation._id] || 0;
              const isActive = conversation._id === activeConversationId;
              const last = conversation.lastMessage;
              const preview = previewText(conversation);

              return (
                <div
                  key={conversation._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => select(conversation)}
                  onKeyDown={(e) => e.key === "Enter" && select(conversation)}
                  className={cn(
                    "group mb-0.5 flex cursor-pointer items-center gap-3 rounded-2xl px-2.5 py-2.5 transition",
                    isActive ? "bg-elevated" : "hover:bg-elevated/60",
                  )}
                >
                  {conversation.isChannel ? (
                    <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[28%] bg-elevated text-muted ring-1 ring-line">
                      {conversation.visibility === "private" ? <Lock size={19} /> : <Hash size={21} />}
                    </span>
                  ) : conversation.isGroupChat ? (
                    <Avatar src={avatar} name={name} size={46} icon={<Users size={21} />} />
                  ) : (
                    <Avatar src={avatar} name={name} size={46} presence={presence} />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="flex-1 truncate text-sm font-semibold text-ink">{name}</p>
                      {conversation.isMuted && (
                        <BellOff size={12} className="shrink-0 text-faint" title="Muted" />
                      )}
                      {last && (
                        <span className="shrink-0 text-[11px] text-faint">
                          {formatTimestamp(last.timestamp || last.createdAt)}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p className={cn("flex-1 truncate text-xs", unread ? "font-medium text-accent" : "text-muted")}>
                        {preview.isDraft ? (
                          <>
                            <span className="font-semibold text-orange">Draft: </span>
                            {preview.text}
                          </>
                        ) : (
                          preview.text
                        )}
                      </p>
                      {huddles[conversation._id]?.participantCount > 0 && (
                        <span className="shrink-0 text-[11px] font-semibold text-success">🎧 {huddles[conversation._id].participantCount}</span>
                      )}
                      {unread === 0 && conversation.markedUnreadFrom && !isActive && (
                        <span aria-label="Marked unread" className="h-2.5 w-2.5 shrink-0 rounded-full bg-orange" />
                      )}
                      {unread > 0 && !isActive && (
                        <CountBadge count={unread} tone={conversation.isMuted ? "accent" : "orange"} />
                      )}
                      {conversation.isPinned && (
                        <Pin size={13} className="shrink-0 rotate-45 fill-accent text-accent" />
                      )}
                    </div>
                  </div>

                  <IconButton
                    size="sm"
                    label="Conversation options"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenu({ anchor: e.currentTarget, id: conversation._id });
                    }}
                    className="!w-6 md:hidden md:group-hover:inline-flex md:focus-visible:inline-flex"
                  >
                    <MoreVertical size={16} />
                  </IconButton>
                </div>
              );
                  })}
                </div>
              );
            })}

            {searchTerm.trim().length >= 2 && (
              <div className="mt-3 border-t border-line pt-3">
                <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Messages {searchingMessages ? "(searching…)" : `(${globalResults.length})`}
                </p>
                {globalResults.map((msg) => (
                  <button
                    key={msg._id}
                    type="button"
                    onClick={() => openMessageMatch(msg)}
                    className="flex w-full items-start gap-2.5 rounded-2xl px-2.5 py-2 text-left transition hover:bg-elevated/60"
                  >
                    <MessageSquare size={15} className="mt-0.5 shrink-0 text-accent" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink">
                        {msg.conversation?.name || msg.sender?.username}
                      </p>
                      <p className="truncate text-xs text-muted">
                        @{msg.sender?.username}: {msg.content || msg.fileName}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-faint">
                      {formatTimestamp(msg.timestamp || msg.createdAt)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <Menu open={Boolean(menu.anchor)} anchorEl={menu.anchor} onClose={closeMenu} placement="bottom-end">
        <MenuItem
          icon={menuConversation?.isPinned ? <PinOff size={17} /> : <Pin size={17} />}
          onClick={() => dispatch(pinConversation(menu.id))}
        >
          {menuConversation?.isPinned ? "Remove from Starred" : "Add to Starred"}
        </MenuItem>
        {menuConversation?.isMuted ? (
          <MenuItem icon={<Bell size={17} />} onClick={() => dispatch(muteConversation(menu.id, false))}>
            Unmute notifications
          </MenuItem>
        ) : (
          <>
            <MenuItem icon={<BellOff size={17} />} onClick={() => dispatch(muteConversation(menu.id, true, 60))}>
              Mute for 1 hour
            </MenuItem>
            <MenuItem icon={<BellOff size={17} />} onClick={() => dispatch(muteConversation(menu.id, true, 480))}>
              Mute for 8 hours
            </MenuItem>
            <MenuItem icon={<BellOff size={17} />} onClick={() => dispatch(muteConversation(menu.id, true, null))}>
              Mute always
            </MenuItem>
          </>
        )}
        <MenuItem
          icon={menuConversation?.isArchived ? <ArchiveRestore size={17} /> : <Archive size={17} />}
          onClick={() => dispatch(archiveConversation(menu.id))}
        >
          {menuConversation?.isArchived ? "Unarchive" : "Archive"}
        </MenuItem>
        <MenuDivider />
        {[{ id: "personal", name: "Personal" }, ...folders].map((folder) => (
          <MenuItem
            key={folder.id}
            icon={<Folder size={17} />}
            selected={(menuConversation?.category || "personal") === folder.id}
            onClick={() => dispatch(updateConversationCategory(menu.id, folder.id))}
          >
            Move to {folder.name}
          </MenuItem>
        ))}
        <MenuDivider />
        <MenuItem
          icon={<Trash2 size={17} />}
          danger
          onClick={() => {
            if (menuConversation) setDeleteTarget(menuConversation);
          }}
        >
          Delete conversation
        </MenuItem>
      </Menu>

      <Menu open={Boolean(newAnchor)} anchorEl={newAnchor} onClose={() => setNewAnchor(null)} placement="bottom-end">
        <MenuItem icon={<Users size={17} />} onClick={onOpenCreateGroupModal}>
          New group
        </MenuItem>
        {myRole !== "guest" && (
          <MenuItem icon={<Hash size={17} />} onClick={() => setDialog("channel")}>
            New channel
          </MenuItem>
        )}
        <MenuItem icon={<Compass size={17} />} onClick={() => setDialog("browse")}>
          Browse channels
        </MenuItem>
      </Menu>
      <CreateChannelModal open={dialog === "channel"} onClose={() => setDialog(null)} />
      <BrowseChannelsModal open={dialog === "browse"} onClose={() => setDialog(null)} onCreate={() => setDialog("channel")} />
      <FoldersModal open={dialog === "folders"} onClose={() => setDialog(null)} folders={folders} />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete conversation?"
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const targetId = deleteTarget._id;
                setDeleteTarget(null);
                dispatch(deleteConversation(targetId, "me"));
              }}
            >
              Delete for me
            </Button>
            {(!deleteTarget?.isGroupChat ||
              deleteTarget?.admin?._id === currentUserId ||
              deleteTarget?.admin === currentUserId ||
              (deleteTarget?.adminIds || []).includes(currentUserId)) && (
              <Button
                variant="danger"
                onClick={() => {
                  const targetId = deleteTarget._id;
                  setDeleteTarget(null);
                  dispatch(deleteConversation(targetId, "everyone"));
                }}
              >
                Delete for everyone
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm text-muted">
          “Delete for me” hides this conversation and clears old messages from your view. If the other person messages later, the chat reopens cleanly without old history.
        </p>
      </Modal>
    </div>
  );
};

export default ConversationList;
