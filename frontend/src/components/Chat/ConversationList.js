import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { SPRING_SNAPPY } from "../../utils/motion";
import { useDispatch, useSelector } from "react-redux";
import {
  Archive,
  ArchiveRestore,
  AtSign,
  BarChart2,
  Bell,
  BellOff,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Compass,
  Film,
  Folder,
  FolderPlus,
  Hash,
  Headphones,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  MoreVertical,
  Music,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  User as UserIcon,
  Users,
  Video,
} from "lucide-react";
import { Avatar, Button, Chip, CountBadge, IconButton, Input, Menu, MenuDivider, MenuItem, Modal, Skeleton, cn } from "../ui";
import {
  archiveConversation,
  deleteConversation,
  fetchConversations,
  markConversationAsRead,
  muteConversation,
  openSavedMessages,
  pinConversation,
  updateConversationCategory,
} from "../../redux/actions/chatActions";
import { draftOf } from "../../utils/drafts";
import { useTranslation } from "../../i18n";
import { goToMessage } from "../../redux/actions/threadActions";
import { useNavigate } from "react-router-dom";
import StoriesStrip from "../Stories/StoriesStrip";
import WorkspaceSwitcher from "../Workspace/WorkspaceSwitcher";
import CreateChannelModal from "../Workspace/CreateChannelModal";
import BrowseChannelsModal from "../Workspace/BrowseChannelsModal";
import FoldersModal from "./FoldersModal";
import SearchFilters from "./SearchFilters";
import useMessageSearch from "../../hooks/useMessageSearch";
import { EMPTY_FILTERS, hasFilters } from "../../utils/searchParams";
import { formatListTime, snippetOf } from "../../utils/chat";
import { MeetingChatList, MeetingChatModal } from "./MeetingChats";
import DraftsModal from "./DraftsModal";

// Used until the user saves folders of their own.
const DEFAULT_FOLDERS = [
  { id: "work", name: "Work", labelKey: "chat.work" },
  { id: "news", name: "News", labelKey: "chat.news" },
  { id: "friends", name: "Friends", labelKey: "chat.friends" },
];

const SECTIONS = [
  { key: "starred", labelKey: "side.starred", match: (c) => c.isPinned },
  { key: "channels", labelKey: "side.channels", match: (c) => !c.isPinned && c.isChannel },
  { key: "direct", labelKey: "side.direct", match: (c) => !c.isPinned && !c.isChannel && !c.isSaved },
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
  const [searchFilters, setSearchFilters] = useState(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  // One letter matches nearly everything, so text search starts at two.
  const messageQuery = searchTerm.trim().length >= 2 ? searchTerm : "";
  const search = useMessageSearch("/messages/search", messageQuery, searchFilters);
  const [menu, setMenu] = useState({ anchor: null, id: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [newAnchor, setNewAnchor] = useState(null);
  const [dialog, setDialog] = useState(null); // "channel" | "browse" | "folders" | "drafts"
  const [view, setView] = useState(null); // null | "unread" | "meetings"
  // A chat opened from the Unread list stays there while you're reading it.
  const [openedUnreadId, setOpenedUnreadId] = useState(null);
  const [meetingChat, setMeetingChat] = useState(null);
  const [collapsed, setCollapsed] = useState({});
  const [contextFilter, setContextFilter] = useState("all"); // "all" | "personal" | "workspace"

  const folders = savedFolders?.length ? savedFolders : DEFAULT_FOLDERS;
  const filters = [
    { key: "all", label: t("chat.all"), category: null, archived: false },
    { key: "unread", label: t("side.unread"), view: "unread", category: null, archived: false },
    { key: "meetings", label: t("side.meetingChats"), view: "meetings", category: null, archived: false },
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

  const changeFilter = (filter) => {
    setSearchTerm("");
    setSearchFilters(EMPTY_FILTERS);
    setShowFilters(false);
    setView(filter.view || null);
    setOpenedUnreadId(null);
    dispatch(fetchConversations(filter.category, filter.archived));
  };

  const select = (conversation) => {
    if (view === "unread") setOpenedUnreadId(conversation._id);
    onConversationSelect(conversation);
    if (unreadCounts[conversation._id] > 0) {
      dispatch(markConversationAsRead(conversation._id));
    }
  };

  const openMessageMatch = (msg) => dispatch(goToMessage(msg, navigate));

  const display = (conversation) => {
    if (conversation.isSaved) return { name: t("chat.savedMessages") };
    if (conversation.isGroupChat) {
      return { name: conversation.name || t("chat.newGroup"), avatar: conversation.groupAvatar, presence: "offline" };
    }
    const other = getOtherMember(conversation, currentUser);
    const live = liveUsers.find((u) => u._id === other?._id);
    const online = live ? live.online : other?.online;
    const peerInCall =
      (call.isCallInProgress || call.isReceivingCall || call.isMakingCall) &&
      [call.caller?._id, call.callee?._id].includes(other?._id);
    return {
      name: other?.username || t("chat.unknownUser"),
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
    const shown =
      view === "unread"
        ? here.filter(
          (c) =>
            unreadCounts[c._id] > 0 ||
            c.markedUnreadFrom ||
            (c._id === openedUnreadId && c._id === activeConversationId),
        )
        : here;
    const term = searchTerm.trim().toLowerCase();
    if (!term) return shown;
    return shown.filter((conversation) => {
      const name = conversation.isSaved
        ? t("chat.savedMessages")
        : conversation.isGroupChat
          ? conversation.name
          : getOtherMember(conversation, currentUser)?.username;
      return name?.toLowerCase().includes(term);
    });
  }, [conversations, searchTerm, currentUser, workspaceId, contextFilter, t, view, unreadCounts, openedUnreadId, activeConversationId]);

  const draftCount = conversations.filter((c) => draftOf(currentUser?._id, c)).length;

  const previewText = (conversation) => {
    const draft = draftOf(currentUser?._id, conversation);
    if (draft && conversation._id !== activeConversationId) {
      return { isDraft: true, text: draft };
    }

    const last = conversation.lastMessage;
    if (!last) {
      const key = conversation.isSaved
        ? "chat.savedHint"
        : conversation.isChannel
          ? "side.noMessages"
          : conversation.isGroupChat
            ? "side.groupCreated"
            : "side.sayHello";
      return { isDraft: false, text: t(key) };
    }
    const senderId = last.sender?._id || last.sender;
    const mine = senderId === currentUser?._id;
    const who = last.botName
      ? `${last.botName}: `
      : mine
        ? conversation.isSaved
          ? ""
          : `${t("side.you")} `
        : conversation.isGroupChat && last.sender?.username
          ? `${last.sender.username}: `
          : "";
    const isMedia = last.type && last.type !== "text" && last.type !== "html";
    const isVoice = /^voice-message/.test(last.fileName || "");
    const Icon = isMedia
      ? {
          image: ImageIcon,
          video: Video,
          audio: isVoice ? Mic : Music,
          gif: Film,
          sticker: Sparkles,
          poll: BarChart2,
          location: MapPin,
          contact: UserIcon,
        }[last.type] || Paperclip
      : null;
    const body = isMedia
      ? {
          image: t("side.photo"),
          video: t("side.video"),
          audio: t(isVoice ? "side.voice" : "side.audio"),
          gif: "GIF",
          sticker: "Sticker",
          poll: last.poll?.question || "Poll",
          location: last.location?.label || "Location",
          contact: last.sharedContact?.username || "Contact",
        }[last.type] || t("side.file")
      : last.content || t("side.attachment");
    return { isDraft: false, who, icon: Icon, text: body };
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="safe-top px-3 pb-2 pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <WorkspaceSwitcher />
            <div className="flex rounded-lg bg-elevated p-0.5 text-[11px]">
              {[
                ["all", t("side.contextAll")],
                ["personal", t("side.contextPersonal")],
                ["workspace", t("side.contextWork")],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setContextFilter(key)}
                  className={cn(
                    "relative rounded-md px-2 py-0.5 font-medium transition-colors",
                    contextFilter === key ? "text-ink" : "text-muted hover:text-ink",
                  )}
                >
                  {contextFilter === key && (
                    <motion.span
                      layoutId="context-filter-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-md bg-surface shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              ))}
            </div>
          </div>
          <IconButton label={t("side.newMenu")} tone="accent" onClick={(e) => setNewAnchor(e.currentTarget)}>
            <Plus size={19} />
          </IconButton>
        </div>
        <Input
          placeholder={t("chat.searchPlaceholder")}
          aria-label={t("side.searchLabel")}
          startIcon={<Search size={17} />}
          endAdornment={
            <IconButton
              size="sm"
              label={t("search.filters")}
              active={showFilters || hasFilters(searchFilters)}
              onClick={() => setShowFilters((v) => !v)}
            >
              <SlidersHorizontal size={15} />
            </IconButton>
          }
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="!h-10 !border-transparent !bg-elevated text-sm"
        />
        {showFilters && (
          <div className="mt-2">
            <SearchFilters value={searchFilters} onChange={setSearchFilters} />
          </div>
        )}

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {filters.map((filter) => (
            <Chip
              key={filter.key}
              active={(view || activeFilter) === filter.key}
              onClick={() => changeFilter(filter)}
            >
              {filter.label}
            </Chip>
          ))}
          <IconButton size="sm" label={t("side.editFolders")} onClick={() => setDialog("folders")}>
            <FolderPlus size={16} />
          </IconButton>
        </div>
      </div>

      <StoriesStrip />
      <button
        type="button"
        onClick={() => navigate("/activity")}
        className="mx-2 mb-0.5 flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-semibold text-ink hover:bg-elevated/60"
      >
        <AtSign size={15} className="text-accent" /> {t("side.mentions")}
      </button>
      <button
        type="button"
        onClick={() => dispatch(openSavedMessages())}
        className="mx-2 mb-0.5 flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-semibold text-ink hover:bg-elevated/60"
      >
        <Bookmark size={15} className="text-accent" /> {t("saved.open")}
      </button>
      <button
        type="button"
        onClick={() => setDialog("drafts")}
        className="mx-2 mb-0.5 flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-semibold text-ink hover:bg-elevated/60"
      >
        <Pencil size={15} className="text-accent" />
        <span className="flex-1">{t("side.drafts")}</span>
        {draftCount > 0 && <span className="text-xs text-muted">{draftCount}</span>}
      </button>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {loadingConversations && conversations.length === 0 ? (
          [...Array(6)].map((_, i) => <RowSkeleton key={i} />)
        ) : view === "meetings" ? (
          <MeetingChatList query={searchTerm} onOpen={setMeetingChat} />
        ) : filtered.length === 0 && !search.active && (searchTerm.trim() || view || activeFilter !== "all") ? (
          <p className="px-6 py-14 text-center text-sm text-muted">
            {searchTerm.trim()
              ? t("side.noMatch")
              : view === "unread"
                ? t("side.caughtUp")
                : activeFilter === "archived"
                  ? t("side.noArchived")
                  : t("side.noInFolder")}
          </p>
        ) : (
          <>
            {!searchTerm.trim() && activeFilter === "all" && conversations.length === 0 && (
              <p className="px-6 py-6 text-center text-sm text-muted">
                {t("side.noConversations")}
              </p>
            )}
            {SECTIONS.map((section) => {
              const rows = filtered.filter(section.match);
              const isChannels = section.key === "channels";
              // Channels keeps its header even when empty, for the add buttons.
              if (!rows.length && !(isChannels && !searchTerm.trim() && !view && activeFilter === "all")) return null;
              const hidden = collapsed[section.key] && !searchTerm.trim();
              return (
                <div key={section.key}>
                  <SectionHeader
                    label={t(section.labelKey)}
                    collapsed={hidden}
                    unread={rows.reduce((sum, c) => sum + (unreadCounts[c._id] || 0), 0)}
                    onToggle={() => setCollapsed((v) => ({ ...v, [section.key]: !v[section.key] }))}
                    actions={
                      isChannels && (
                        <>
                          <IconButton size="sm" label={t("side.browse")} onClick={() => setDialog("browse")}>
                            <Compass size={15} />
                          </IconButton>
                          {myRole !== "guest" && (
                            <IconButton size="sm" label={t("side.createChannel")} onClick={() => setDialog("channel")}>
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
                          "group relative mb-0.5 flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 transition",
                          isActive
                            ? "bg-elevated before:absolute before:bottom-2 before:left-1 before:top-2 before:w-[3px] before:rounded-full before:bg-accent"
                            : "hover:bg-elevated/60",
                        )}
                      >
                        {conversation.isSaved ? (
                          <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-accent text-on-accent">
                            <Bookmark size={16} />
                          </span>
                        ) : conversation.isChannel ? (
                          <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[28%] bg-elevated text-muted ring-1 ring-line">
                            {conversation.visibility === "private" ? <Lock size={15} /> : <Hash size={16} />}
                          </span>
                        ) : conversation.isGroupChat ? (
                          <Avatar src={avatar} name={name} size={34} icon={<Users size={16} />} />
                        ) : (
                          <Avatar src={avatar} name={name} size={34} presence={presence} />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="flex-1 truncate text-sm font-semibold text-ink">{name}</p>
                            {conversation.isMuted && (
                              <BellOff size={12} className="shrink-0 text-faint" title={t("chat.mutedTitle")} />
                            )}
                            {last && (
                              <span className="shrink-0 text-[11px] text-faint">
                                {formatListTime(last.timestamp || last.createdAt)}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2">
                            <p className={cn("flex-1 truncate text-xs", unread ? "font-medium text-accent" : "text-muted")}>
                              {preview.isDraft ? (
                                <>
                                  <span className="font-semibold text-orange">{t("side.draft")} </span>
                                  {preview.text}
                                </>
                              ) : (
                                <>
                                  {preview.who}
                                  {preview.icon && (
                                    <preview.icon size={12} className="mr-1 inline shrink-0 align-[-2px] opacity-80" />
                                  )}
                                  {preview.text}
                                </>
                              )}
                            </p>
                            {huddles[conversation._id]?.participantCount > 0 && (
                              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-success">
                                <Headphones size={12} />
                                {huddles[conversation._id].participantCount}
                              </span>
                            )}
                            {unread === 0 && conversation.markedUnreadFrom && !isActive && (
                              <span aria-label={t("side.markedUnread")} className="h-2.5 w-2.5 shrink-0 rounded-full bg-orange" />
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
                          label={t("side.options")}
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

            {search.active && (
              <div className="mt-3 border-t border-line pt-3">
                <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {t("side.messages")}{" "}
                  {search.loading ? "…" : `(${search.results.length}${search.hasMore ? "+" : ""})`}
                </p>
                {!search.loading && search.results.length === 0 && (
                  <p className="px-2.5 py-2 text-xs text-muted">{t("search.noResults")}</p>
                )}
                {search.results.map((msg) => (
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
                        @{msg.sender?.username}: {snippetOf(msg)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-faint">
                      {formatListTime(msg.timestamp || msg.createdAt)}
                    </span>
                  </button>
                ))}
                {search.hasMore && !search.loading && (
                  <button
                    type="button"
                    onClick={search.loadMore}
                    className="w-full rounded-xl px-3 py-2 text-center text-xs font-semibold text-accent hover:bg-elevated"
                  >
                    {t("search.loadMore")}
                  </button>
                )}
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
          {menuConversation?.isPinned ? t("side.removeStar") : t("side.addStar")}
        </MenuItem>
        {menuConversation?.isMuted ? (
          <MenuItem icon={<Bell size={17} />} onClick={() => dispatch(muteConversation(menu.id, false))}>
            {t("side.unmute")}
          </MenuItem>
        ) : (
          <>
            <MenuItem icon={<BellOff size={17} />} onClick={() => dispatch(muteConversation(menu.id, true, 60))}>
              {t("side.mute1h")}
            </MenuItem>
            <MenuItem icon={<BellOff size={17} />} onClick={() => dispatch(muteConversation(menu.id, true, 480))}>
              {t("side.mute8h")}
            </MenuItem>
            <MenuItem icon={<BellOff size={17} />} onClick={() => dispatch(muteConversation(menu.id, true, null))}>
              {t("side.muteAlways")}
            </MenuItem>
          </>
        )}
        <MenuItem
          icon={menuConversation?.isArchived ? <ArchiveRestore size={17} /> : <Archive size={17} />}
          onClick={() => dispatch(archiveConversation(menu.id))}
        >
          {menuConversation?.isArchived ? t("side.unarchive") : t("side.archive")}
        </MenuItem>
        <MenuDivider />
        {[{ id: "personal", name: "Personal" }, ...folders].map((folder) => (
          <MenuItem
            key={folder.id}
            icon={<Folder size={17} />}
            selected={(menuConversation?.category || "personal") === folder.id}
            onClick={() => dispatch(updateConversationCategory(menu.id, folder.id))}
          >
            {t("side.moveTo", { folder: folder.id === "personal" ? t("side.contextPersonal") : folder.name })}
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
          {t("side.delete")}
        </MenuItem>
      </Menu>

      <Menu open={Boolean(newAnchor)} anchorEl={newAnchor} onClose={() => setNewAnchor(null)} placement="bottom-end">
        <MenuItem icon={<Users size={17} />} onClick={onOpenCreateGroupModal}>
          {t("side.newGroup")}
        </MenuItem>
        {myRole !== "guest" && (
          <MenuItem icon={<Hash size={17} />} onClick={() => setDialog("channel")}>
            {t("side.newChannel")}
          </MenuItem>
        )}
        <MenuItem icon={<Compass size={17} />} onClick={() => setDialog("browse")}>
          {t("side.browse")}
        </MenuItem>
      </Menu>
      <CreateChannelModal open={dialog === "channel"} onClose={() => setDialog(null)} />
      <BrowseChannelsModal open={dialog === "browse"} onClose={() => setDialog(null)} onCreate={() => setDialog("channel")} />
      <FoldersModal open={dialog === "folders"} onClose={() => setDialog(null)} folders={folders} />
      {dialog === "drafts" && (
        <DraftsModal
          conversations={conversations}
          currentUserId={currentUser?._id}
          nameFor={(conversation) => display(conversation).name}
          onSelect={select}
          onClose={() => setDialog(null)}
        />
      )}
      {meetingChat && (
        <MeetingChatModal key={meetingChat.code} chat={meetingChat} onClose={() => setMeetingChat(null)} />
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t("side.deleteTitle")}
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const targetId = deleteTarget._id;
                setDeleteTarget(null);
                dispatch(deleteConversation(targetId, "me"));
              }}
            >
              {t("chat.deleteForMe")}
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
                  {t("chat.deleteForEveryone")}
                </Button>
              )}
          </>
        }
      >
        <p className="text-sm text-muted">
          {t("side.deleteHint")}
        </p>
      </Modal>
    </div>
  );
};

export default ConversationList;
