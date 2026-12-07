import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Folder,
  MessageSquare,
  MoreVertical,
  Pin,
  PinOff,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import api from "../../api";
import { Avatar, Button, Chip, CountBadge, IconButton, Input, Menu, MenuDivider, MenuItem, Modal, Skeleton, cn } from "../ui";
import {
  archiveConversation,
  deleteConversation,
  fetchConversations,
  getMessagesAround,
  markConversationAsRead,
  muteConversation,
  pinConversation,
  setActiveConversation,
  updateConversationCategory,
} from "../../redux/actions/chatActions";
import { loadLocalDraft } from "../../utils/drafts";
import { useTranslation } from "../../i18n";
import { APP_NAME } from "../../config/appConfig";

const FILTERS = [
  { key: "all", labelKey: "chat.all", category: null, archived: false },
  { key: "work", labelKey: "chat.work", category: "work", archived: false },
  { key: "news", labelKey: "chat.news", category: "news", archived: false },
  { key: "friends", labelKey: "chat.friends", category: "friends", archived: false },
  { key: "archived", labelKey: "chat.archived", category: null, archived: true },
];

const CATEGORY_LABELS = { personal: "Personal", work: "Work", news: "News", friends: "Friends" };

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

  const [searchTerm, setSearchTerm] = useState("");
  const [globalResults, setGlobalResults] = useState([]);
  const [searchingMessages, setSearchingMessages] = useState(false);
  const [menu, setMenu] = useState({ anchor: null, id: null });
  const [deleteTarget, setDeleteTarget] = useState(null);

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

  const openMessageMatch = (msg) => {
    const conv = conversations.find((c) => c._id === (msg.conversation?._id || msg.conversation));
    if (!conv) return;
    dispatch(setActiveConversation(conv));
    setTimeout(() => {
      dispatch(getMessagesAround(conv._id, msg._id));
    }, 30);
  };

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
    const term = searchTerm.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter((conversation) => {
      const name = conversation.isGroupChat
        ? conversation.name
        : getOtherMember(conversation, currentUser)?.username;
      return name?.toLowerCase().includes(term);
    });
  }, [conversations, searchTerm, currentUser]);

  const previewText = (conversation) => {
    const localDraft = loadLocalDraft(currentUser?._id, conversation._id).text;
    const draft = (localDraft || conversation.draft || "").trim();
    if (draft && conversation._id !== activeConversationId) {
      return { isDraft: true, text: draft };
    }

    const last = conversation.lastMessage;
    if (!last) return { isDraft: false, text: conversation.isGroupChat ? "Group created" : "Say hello 👋" };
    const senderId = last.sender?._id || last.sender;
    const mine = senderId === currentUser?._id;
    const who = mine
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
        <div className="mb-2 flex items-center justify-between gap-2 md:hidden">
          <h1 className="text-xl font-semibold tracking-tight text-ink">{APP_NAME}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder={t("chat.searchPlaceholder")}
            aria-label="Search chats and messages"
            startIcon={<Search size={17} />}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            wrapperClassName="flex-1"
            className="!h-10 !border-transparent !bg-elevated text-sm"
          />
          <IconButton label="New group" tone="accent" onClick={onOpenCreateGroupModal}>
            <UserPlus size={19} />
          </IconButton>
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {FILTERS.map((filter) => (
            <Chip key={filter.key} active={activeFilter === filter.key} onClick={() => changeFilter(filter)}>
              {t(filter.labelKey)}
            </Chip>
          ))}
        </div>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {loadingConversations && conversations.length === 0 ? (
          [...Array(6)].map((_, i) => <RowSkeleton key={i} />)
        ) : filtered.length === 0 && globalResults.length === 0 && !searchingMessages ? (
          <p className="px-6 py-14 text-center text-sm text-muted">
            {searchTerm.trim()
              ? "No chats or messages match your search."
              : activeFilter === "archived"
                ? "No archived chats."
                : "No conversations yet. Add a friend from People to start chatting."}
          </p>
        ) : (
          <>
            {filtered.map((conversation) => {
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
                  {conversation.isGroupChat ? (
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
          {menuConversation?.isPinned ? "Unpin" : "Pin to top"}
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
        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
          <MenuItem
            key={key}
            icon={<Folder size={17} />}
            selected={(menuConversation?.category || "personal") === key}
            onClick={() => dispatch(updateConversationCategory(menu.id, key))}
          >
            Move to {label}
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
