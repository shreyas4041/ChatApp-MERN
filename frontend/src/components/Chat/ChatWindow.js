import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Clock,
  Flag,
  Info,
  MoreVertical,
  Phone,
  Pin,
  Search,
  Star,
  Timer,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import api from "../../api";
import MessageItem from "./MessageItem";
import MessageInput from "./MessageInput";
import GroupInfoModal from "./GroupInfoModal";
import BlockedUsersList from "../BlockUserList/BlockedUsersList";
import PollModal from "./PollModal";
import ScheduleMessageModal from "./ScheduleMessageModal";
import LocationContactModal from "./LocationContactModal";
import StarredMessagesModal from "./StarredMessagesModal";
import ReadReceiptsModal from "./ReadReceiptsModal";
import ReportUserModal from "../Safety/ReportUserModal";
import { Alert, Avatar, Button, Chip, IconButton, Menu, MenuDivider, MenuItem, Modal, Skeleton } from "../ui";
import {
  accessOrCreateConversation,
  clearConversationMessages,
  createPollAction,
  getMessagesAround,
  getOlderConversationMessages,
  muteConversation,
  sendMessageAction,
  setDisappearingDuration,
  togglePinMessage,
  uploadFileAction,
} from "../../redux/actions/chatActions";
import { sendTypingSignalSocket } from "../../services/socketService";
import { initiateCallAction } from "../../redux/actions/callActions";
import { blockUser, unblockUser } from "../../redux/actions/userActions";

const DISAPPEARING_OPTIONS = [
  { seconds: 0, label: "Off" },
  { seconds: 30, label: "30 seconds" },
  { seconds: 300, label: "5 minutes" },
  { seconds: 3600, label: "1 hour" },
  { seconds: 86400, label: "24 hours" },
  { seconds: 604800, label: "7 days" },
];

const formatDayLabel = (dateString) => {
  const date = new Date(dateString);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  });
};

const DateSeparator = ({ date }) => (
  <div className="my-4 flex justify-center">
    <span className="rounded-full bg-elevated px-3 py-1 text-[11px] font-semibold text-muted">
      {formatDayLabel(date)}
    </span>
  </div>
);

const MsgSkeleton = () => (
  <div className="mb-4 flex gap-3 px-1">
    <Skeleton className="h-8 w-8 rounded-full" />
    <Skeleton className="h-12 w-1/2 rounded-2xl" />
  </div>
);

const ChatWindow = ({ onToggleUserInfo, onBack }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const {
    activeConversation,
    messages,
    loadingMessages,
    typingUsers,
    loadingOlderMessages,
    hasMoreOlderMessages,
  } = useSelector((s) => s.chat);
  const { user: currentUser } = useSelector((s) => s.auth);
  const {
    users: allUsers,
    blockedUsers,
    blockedByUsers,
  } = useSelector((s) => s.users);
  const { isCallInProgress, isReceivingCall, isMakingCall } = useSelector((s) => s.call);

  const messagesEndRef = useRef(null);
  const containerRef = useRef(null);
  const prevScrollHeightRef = useRef(null);
  const lastMessageIdRef = useRef(null);
  const stickToBottomRef = useRef(true);

  const [anchorEl, setAnchorEl] = useState(null);
  const [search, setSearch] = useState(null);
  const [searchResults, setSearchResults] = useState([]);
  const [searchingServer, setSearchingServer] = useState(false);
  const [highlightedId, setHighlightedId] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [pinIndex, setPinIndex] = useState(0);
  const [activeGroupCall, setActiveGroupCall] = useState(null);

  const [isGroupInfoOpen, setGroupInfoOpen] = useState(false);
  const [isBlockedUsersOpen, setBlockedUsersOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [scheduleState, setScheduleState] = useState({ open: false, text: "" });
  const [shareModal, setShareModal] = useState({ open: false, tab: "location" });
  const [starredOpen, setStarredOpen] = useState(false);
  const [readByMsg, setReadByMsg] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [initialScrollDone, setInitialScrollDone] = useState(false);

  const isGroup = Boolean(activeConversation?.isGroupChat);
  const isGroupAdmin = useMemo(() => {
    if (!isGroup || !activeConversation) return false;
    const myId = currentUser?._id;
    const adminId = activeConversation.admin?._id || activeConversation.admin;
    return adminId === myId || (activeConversation.adminIds || []).includes(myId);
  }, [isGroup, activeConversation, currentUser?._id]);

  const isBlocked = useMemo(() => {
    if (!activeConversation || isGroup) return false;
    const other = activeConversation.members.find((m) => m._id !== currentUser._id);
    return Boolean(
      other &&
        (blockedUsers.includes(other._id) || (blockedByUsers || []).includes(other._id)),
    );
  }, [activeConversation, isGroup, currentUser._id, blockedUsers, blockedByUsers]);

  const adminsOnlyBlocked = Boolean(
    isGroup && activeConversation?.onlyAdminsCanPost && !isGroupAdmin,
  );

  const filteredMsgs = useMemo(() => {
    if (!activeConversation || isGroup) return messages;
    const other = activeConversation.members.find((m) => m._id !== currentUser._id);
    if (other && blockedUsers.includes(other._id)) {
      return messages.filter((m) => m.sender?._id === currentUser._id);
    }
    return messages;
  }, [messages, activeConversation, isGroup, currentUser._id, blockedUsers]);

  const grouped = useMemo(() => {
    if (!filteredMsgs || filteredMsgs.length === 0) return [];
    const groups = [];
    let currentGroup = null;

    filteredMsgs.forEach((msg, i) => {
      const msgDate = new Date(msg.timestamp).toDateString();
      const prevMsg = i > 0 ? filteredMsgs[i - 1] : null;
      const shouldStartNewGroup =
        !prevMsg ||
        prevMsg.sender?._id !== msg.sender?._id ||
        new Date(msg.timestamp) - new Date(prevMsg.timestamp) > 5 * 60 * 1000 ||
        new Date(msg.timestamp).toDateString() !== new Date(prevMsg.timestamp).toDateString();

      if (shouldStartNewGroup) {
        if (currentGroup && currentGroup.messages.length > 0) groups.push(currentGroup);
        currentGroup = { date: msgDate, showAvatar: true, showTimestamp: true, messages: [msg] };
      } else {
        currentGroup.messages.push({ ...msg, showAvatar: false, showTimestamp: false });
      }
      if (i === filteredMsgs.length - 1 && currentGroup?.messages.length > 0) groups.push(currentGroup);
    });
    return groups;
  }, [filteredMsgs]);

  // Server-side search across ALL messages in this conversation.
  useEffect(() => {
    if (!activeConversation?._id || search === null || !search.trim()) {
      setSearchResults([]);
      setSearchingServer(false);
      return;
    }
    setSearchingServer(true);
    const timer = setTimeout(() => {
      api
        .get(`/conversations/${activeConversation._id}/messages/search?q=${encodeURIComponent(search.trim())}`)
        .then(({ data }) => setSearchResults(data || []))
        .catch(() => setSearchResults([]))
        .finally(() => setSearchingServer(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [search, activeConversation?._id]);

  // Check if a group call is already live in this group.
  useEffect(() => {
    if (!activeConversation?._id || !isGroup) {
      setActiveGroupCall(null);
      return;
    }
    api
      .get(`/meetings/group/${activeConversation._id}/active`)
      .then(({ data }) => setActiveGroupCall(data || null))
      .catch(() => setActiveGroupCall(null));
  }, [activeConversation?._id, isGroup]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container && prevScrollHeightRef.current !== null) {
      container.scrollTop = container.scrollHeight - prevScrollHeightRef.current;
      prevScrollHeightRef.current = null;
    }
  }, [messages]);

  useEffect(() => {
    if (loadingOlderMessages || messages.length === 0) return;
    const last = messages[messages.length - 1];
    const isNewLast = last?._id !== lastMessageIdRef.current;
    lastMessageIdRef.current = last?._id;
    if (!isNewLast) return;
    const container = containerRef.current;
    const nearBottom = container
      ? container.scrollHeight - container.scrollTop - container.clientHeight < 200
      : true;
    if (!initialScrollDone || last?.sender?._id === currentUser._id || nearBottom) {
      messagesEndRef.current?.scrollIntoView({
        behavior: initialScrollDone ? "smooth" : "auto",
      });
      if (!initialScrollDone) setInitialScrollDone(true);
    }
  }, [messages, loadingOlderMessages, currentUser._id, initialScrollDone]);

  useEffect(() => {
    setInitialScrollDone(false);
    setSearch(null);
    setSearchResults([]);
    setReplyTo(null);
    setPinIndex(0);
    lastMessageIdRef.current = null;
    stickToBottomRef.current = true;
  }, [activeConversation?._id]);

  const handleLoadOlder = useCallback(() => {
    if (!loadingOlderMessages && hasMoreOlderMessages && activeConversation && messages.length > 0) {
      const oldest = messages[0];
      if (oldest?.timestamp) {
        prevScrollHeightRef.current = containerRef.current?.scrollHeight ?? null;
        dispatch(getOlderConversationMessages(activeConversation._id, oldest.timestamp));
      }
    }
  }, [dispatch, activeConversation, messages, loadingOlderMessages, hasMoreOlderMessages]);

  useEffect(() => {
    const c = containerRef.current;
    const fn = () => {
      if (c && c.scrollTop < 50 && !loadingOlderMessages && hasMoreOlderMessages) handleLoadOlder();
    };
    if (c) c.addEventListener("scroll", fn);
    return () => {
      if (c) c.removeEventListener("scroll", fn);
    };
  }, [handleLoadOlder, loadingOlderMessages, hasMoreOlderMessages]);

  const jumpToMessage = useCallback(
    async (messageId) => {
      if (!messageId || !activeConversation?._id) return;
      const tryScroll = () => {
        const el = containerRef.current?.querySelector(`[data-message-id="${messageId}"]`);
        if (!el) return false;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedId(messageId);
        setTimeout(() => setHighlightedId(null), 1800);
        return true;
      };
      if (!tryScroll()) {
        await dispatch(getMessagesAround(activeConversation._id, messageId));
        setTimeout(tryScroll, 80);
      }
    },
    [dispatch, activeConversation?._id],
  );

  if (!activeConversation) return null;

  const pinnedList = (activeConversation.pinnedMessages || []).filter((p) => p?.message);
  const pinnedIds = new Set(pinnedList.map((p) => String(p.message?._id || p.message)));
  const currentPin = pinnedList[pinIndex % Math.max(pinnedList.length, 1)];

  const handleMenuClose = () => setAnchorEl(null);
  const handleClearChat = () => {
    handleMenuClose();
    setClearOpen(true);
  };
  const handleBlockToggle = () => {
    handleMenuClose();
    if (!isGroup) {
      const o = activeConversation.members.find((m) => m._id !== currentUser._id);
      if (o) dispatch(blockedUsers.includes(o._id) ? unblockUser(o._id) : blockUser(o._id));
    }
  };

  const handleSend = (content, type = "text", extra = null) => {
    if ((content?.trim?.() || type !== "text") && currentUser && activeConversation && !isBlocked && !adminsOnlyBlocked) {
      dispatch(
        sendMessageAction({
          conversationId: activeConversation._id,
          content: typeof content === "string" ? content.trim() : "",
          type,
          ...(replyTo && { replyTo: replyTo._id }),
          ...(extra && extra),
        }),
      );
      setReplyTo(null);
    } else if (isBlocked) {
      toast.warning("You cannot message this user.");
    }
  };

  const handleFileUpload = (file) => {
    if (isBlocked || adminsOnlyBlocked) return toast.warning("Sending attachments is disabled.");
    dispatch(uploadFileAction(file, activeConversation._id));
  };

  const handleTyping = (t) => {
    if (activeConversation) sendTypingSignalSocket(activeConversation._id, t);
  };

  const handleCall = async (callType = "audio") => {
    handleMenuClose();
    if (isGroup) {
      try {
        const { data } = await api.post(`/meetings/group/${activeConversation._id}`, { callType });
        navigate(`/meet/${data.code}`);
      } catch (err) {
        toast.error(err.response?.data?.message || "Could not start group call.");
      }
      return;
    }
    const o = activeConversation.members.find((m) => m._id !== currentUser._id);
    if (o) {
      if (isBlocked) return toast.warning("Cannot call blocked user.");
      if (isCallInProgress || isReceivingCall || isMakingCall) return toast.warning("Already in a call.");
      dispatch(initiateCallAction(o, currentUser, callType));
    }
  };

  const getOtherInfo = () => {
    if (!isGroup && activeConversation.members) {
      const o = activeConversation.members.find((m) => m._id !== currentUser._id);
      if (o) {
        const u = allUsers.find((x) => x._id === o._id);
        return u ? { ...o, ...u } : o;
      }
    }
    return null;
  };

  const other = getOtherInfo();
  const typingNames = (typingUsers[activeConversation._id] || [])
    .filter((id) => id !== currentUser._id)
    .map((id) => activeConversation.members.find((x) => x._id === id)?.username || "Someone")
    .filter(Boolean);

  const callDisabled = !isGroup && (isCallInProgress || isReceivingCall || isMakingCall);
  const headerName = isGroup
    ? activeConversation.name || "New group"
    : other?.firstName && other?.lastName
      ? `${other.firstName} ${other.lastName}`
      : other?.username || "Unknown user";
  const otherBlockedByMe = blockedUsers.includes(other?._id);
  const onlineCount = activeConversation.members.filter(
    (m) => m._id === currentUser._id || m.online || allUsers.find((u) => u._id === m._id)?.online,
  ).length;

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="safe-top flex shrink-0 items-center gap-0.5 px-2 py-2.5 sm:px-5 sm:py-3.5">
          {onBack && (
            <IconButton label="Back to chats" onClick={onBack} className="-ml-1">
              <ArrowLeft size={21} />
            </IconButton>
          )}

          <button
            onClick={() => onToggleUserInfo && onToggleUserInfo()}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-1 text-left"
            aria-label="Open conversation info"
          >
            {onBack &&
              (isGroup ? (
                <Avatar src={activeConversation.groupAvatar} name={headerName} size={40} icon={<Users size={18} />} />
              ) : (
                <Avatar src={other?.avatar} name={headerName} size={40} />
              ))}
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className="truncate text-lg font-semibold tracking-tight text-ink sm:text-[22px]">
                  {headerName}
                </span>
                {activeConversation.isMuted && <BellOff size={14} className="shrink-0 text-muted" title="Muted" />}
                {activeConversation.disappearingDuration > 0 && (
                  <Timer size={14} className="shrink-0 text-accent" title="Disappearing messages on" />
                )}
                {isBlocked && (
                  <Chip className="!h-5 !bg-danger/10 !px-2 text-[11px] !text-danger">Blocked</Chip>
                )}
              </span>
              <span className="block truncate text-xs">
                {typingNames.length > 0 ? (
                  <span className="font-medium text-accent">
                    {typingNames.join(", ")} {typingNames.length === 1 ? "is" : "are"} typing…
                  </span>
                ) : isGroup ? (
                  <span className="text-muted">
                    {activeConversation.members.length} members, {onlineCount} online
                  </span>
                ) : (
                  other && (
                    <span className={other.online ? "text-success" : "text-muted"}>
                      {other.online
                        ? "online"
                        : other.lastSeen
                          ? `last seen ${new Date(other.lastSeen).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                          : "offline"}
                    </span>
                  )
                )}
              </span>
            </span>
          </button>

          <IconButton
            label="Search in chat"
            active={search !== null}
            onClick={() => setSearch((v) => (v === null ? "" : null))}
          >
            <Search size={20} strokeWidth={1.8} />
          </IconButton>
          <IconButton label={isGroup ? "Group voice call" : "Voice call"} onClick={() => handleCall("audio")} disabled={callDisabled}>
            <Phone size={20} strokeWidth={1.8} />
          </IconButton>
          <IconButton label={isGroup ? "Group video call" : "Video call"} onClick={() => handleCall("video")} disabled={callDisabled}>
            <Video size={21} strokeWidth={1.8} />
          </IconButton>
          <IconButton label="More options" onClick={(e) => setAnchorEl(e.currentTarget)}>
            <MoreVertical size={20} strokeWidth={1.8} />
          </IconButton>

          <Menu open={Boolean(anchorEl)} anchorEl={anchorEl} onClose={handleMenuClose}>
            <MenuItem icon={<Info size={17} />} onClick={() => onToggleUserInfo && onToggleUserInfo()}>
              {isGroup ? "Files and members" : "Contact info"}
            </MenuItem>
            {isGroup && (
              <MenuItem icon={<Users size={17} />} onClick={() => setGroupInfoOpen(true)}>
                Manage group
              </MenuItem>
            )}
            <MenuItem
              icon={activeConversation.isMuted ? <Bell size={17} /> : <BellOff size={17} />}
              onClick={() => dispatch(muteConversation(activeConversation._id, !activeConversation.isMuted))}
            >
              {activeConversation.isMuted ? "Unmute chat" : "Mute chat"}
            </MenuItem>
            <MenuItem icon={<Star size={17} />} onClick={() => setStarredOpen(true)}>
              Starred messages
            </MenuItem>
            <MenuItem icon={<Clock size={17} />} onClick={() => setScheduleState({ open: true, text: "" })}>
              Scheduled messages
            </MenuItem>
            {(!isGroup || isGroupAdmin) && (
              <>
                <MenuDivider />
                {DISAPPEARING_OPTIONS.map((opt) => (
                  <MenuItem
                    key={opt.seconds}
                    icon={<Timer size={16} />}
                    selected={(activeConversation.disappearingDuration || 0) === opt.seconds}
                    onClick={() => dispatch(setDisappearingDuration(activeConversation._id, opt.seconds))}
                  >
                    Disappearing: {opt.label}
                  </MenuItem>
                ))}
              </>
            )}
            <MenuDivider />
            <MenuItem icon={<Trash2 size={17} />} onClick={handleClearChat}>
              Clear chat
            </MenuItem>
            {!isGroup && (
              <>
                <MenuItem icon={<Ban size={17} />} onClick={handleBlockToggle}>
                  {otherBlockedByMe ? "Unblock user" : "Block user"}
                </MenuItem>
                <MenuItem icon={<Flag size={17} />} onClick={() => setReportTarget({ user: other })}>
                  Report user
                </MenuItem>
              </>
            )}
            <MenuDivider />
            <MenuItem icon={<Ban size={17} />} onClick={() => setBlockedUsersOpen(true)}>
              Blocked users
            </MenuItem>
          </Menu>
        </header>

        {activeGroupCall && (
          <div className="mx-3 mb-2 flex items-center justify-between gap-3 rounded-2xl bg-success/15 px-4 py-2 text-sm sm:mx-5">
            <span className="font-semibold text-ink">
              Group {activeGroupCall.callType || "video"} call in progress ({activeGroupCall.participantCount || 1} in room)
            </span>
            <Button size="sm" onClick={() => navigate(`/meet/${activeGroupCall.code}`)}>
              Join call
            </Button>
          </div>
        )}

        {currentPin && (
          <div className="mx-3 mb-2 flex items-center gap-3 rounded-2xl border border-line bg-elevated px-3.5 py-2 sm:mx-5">
            <Pin size={15} className="shrink-0 rotate-45 text-accent" />
            <button
              type="button"
              onClick={() => {
                jumpToMessage(currentPin.message._id);
                if (pinnedList.length > 1) setPinIndex((i) => i + 1);
              }}
              className="min-w-0 flex-1 text-left"
            >
              <p className="text-[11px] font-semibold text-accent">
                Pinned message {pinnedList.length > 1 ? `(${(pinIndex % pinnedList.length) + 1}/${pinnedList.length})` : ""}
              </p>
              <p className="truncate text-xs text-ink">
                {currentPin.message.content || currentPin.message.fileName || `[${currentPin.message.type}]`}
              </p>
            </button>
            {(!isGroup || isGroupAdmin) && (
              <IconButton
                size="sm"
                label="Unpin message"
                onClick={() => dispatch(togglePinMessage(activeConversation._id, currentPin.message._id))}
              >
                <X size={15} />
              </IconButton>
            )}
          </div>
        )}

        {search !== null && (
          <div className="px-3 pb-2 sm:px-5">
            <div className="relative">
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setSearch(null)}
                placeholder="Search all messages in this chat..."
                aria-label="Search messages"
                className="h-10 w-full rounded-xl bg-elevated px-4 pr-9 text-sm text-ink outline-none placeholder:text-faint"
              />
              <button
                type="button"
                onClick={() => setSearch(null)}
                aria-label="Close search"
                className="absolute right-2.5 top-2.5 text-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>
            {search.trim() && (
              <div className="mt-2 max-h-52 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-soft">
                {searchingServer ? (
                  <p className="px-3 py-2 text-xs text-muted">Searching history…</p>
                ) : searchResults.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-muted">No matching messages found.</p>
                ) : (
                  searchResults.map((m) => (
                    <button
                      key={m._id}
                      type="button"
                      onClick={() => jumpToMessage(m._id)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs hover:bg-elevated"
                    >
                      <span className="min-w-0 flex-1 truncate text-ink">
                        <strong className="text-accent">@{m.sender?.username}: </strong>
                        {m.content || m.fileName}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted">
                        {new Date(m.timestamp || m.createdAt).toLocaleDateString()}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {isBlocked && (
          <Alert
            tone="warning"
            className="mx-3 mt-3"
            action={
              otherBlockedByMe ? (
                <Button size="sm" onClick={handleBlockToggle}>
                  Unblock
                </Button>
              ) : null
            }
          >
            {otherBlockedByMe ? "You blocked this user." : "You can't message this user."}
          </Alert>
        )}

        {adminsOnlyBlocked && (
          <Alert tone="info" className="mx-3 mt-2">
            Only group admins can send messages in this group.
          </Alert>
        )}

        <div
          ref={containerRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          }}
          onLoadCapture={() => {
            const el = containerRef.current;
            if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
          }}
          onLoadedMetadataCapture={() => {
            const el = containerRef.current;
            if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
          }}
          className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-4 sm:px-6"
        >
          {loadingOlderMessages && (
            <div className="py-1">
              {[...Array(2)].map((_, i) => (
                <MsgSkeleton key={i} />
              ))}
            </div>
          )}
          {!loadingOlderMessages && hasMoreOlderMessages && messages.length > 0 && (
            <div className="flex justify-center pb-3">
              <Button size="sm" variant="ghost" onClick={handleLoadOlder}>
                Load older messages
              </Button>
            </div>
          )}

          {loadingMessages && messages.length === 0 ? (
            <div className="py-2">
              {[...Array(5)].map((_, i) => (
                <MsgSkeleton key={i} />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <p className="py-16 text-center text-muted">No messages yet. Say hello 👋</p>
          ) : (
            grouped.map((g, gi) => (
              <React.Fragment key={`${g.date}-${gi}`}>
                {(gi === 0 || grouped[gi - 1].date !== g.date) && <DateSeparator date={g.date} />}
                {g.messages.map((msg, mi) => (
                  <MessageItem
                    key={msg._id || `m-${gi}-${mi}`}
                    message={msg}
                    isOwnMessage={msg.sender?._id === currentUser._id}
                    isPinned={pinnedIds.has(String(msg._id))}
                    isAdmin={isGroupAdmin}
                    highlighted={highlightedId === msg._id}
                    onReply={(m) => setReplyTo(m)}
                    onJumpToMessage={jumpToMessage}
                    onTogglePin={(id) => dispatch(togglePinMessage(activeConversation._id, id))}
                    onShowReadBy={(m) => setReadByMsg(m)}
                    onReportMessage={(m) => setReportTarget({ user: m.sender, message: m })}
                    onMessageContact={(uid) => dispatch(accessOrCreateConversation(uid))}
                  />
                ))}
              </React.Fragment>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        <MessageInput
          conversation={activeConversation}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onRestoreReply={(r) => setReplyTo(r)}
          onSendMessage={handleSend}
          onFileUpload={handleFileUpload}
          onTyping={handleTyping}
          onOpenPoll={() => setPollOpen(true)}
          onOpenSchedule={(text) => setScheduleState({ open: true, text: text || "" })}
          onOpenShare={(tab) => setShareModal({ open: true, tab })}
          disabled={isBlocked || adminsOnlyBlocked}
          disabledReason={adminsOnlyBlocked ? "Only admins can post in this group" : undefined}
        />
      </div>

      {isGroup && (
        <GroupInfoModal
          open={isGroupInfoOpen}
          onClose={() => setGroupInfoOpen(false)}
          conversation={activeConversation}
          currentUser={currentUser}
        />
      )}
      <Modal
        open={isBlockedUsersOpen}
        onClose={() => setBlockedUsersOpen(false)}
        bare
        size="sm"
        className="sm:h-[70dvh]"
      >
        <BlockedUsersList onClose={() => setBlockedUsersOpen(false)} />
      </Modal>
      <PollModal
        open={pollOpen}
        onClose={() => setPollOpen(false)}
        onSubmit={(payload) =>
          dispatch(
            createPollAction({
              conversationId: activeConversation._id,
              replyTo: replyTo?._id,
              ...payload,
            }),
          )
        }
      />
      <ScheduleMessageModal
        open={scheduleState.open}
        onClose={() => setScheduleState({ open: false, text: "" })}
        conversationId={activeConversation._id}
        initialText={scheduleState.text}
        replyTo={replyTo}
      />
      <LocationContactModal
        open={shareModal.open}
        onClose={() => setShareModal({ open: false, tab: "location" })}
        initialTab={shareModal.tab}
        onSendLocation={(loc) => handleSend(loc.label || "Shared location", "location", { location: loc })}
        onSendContact={(c) => handleSend(`@${c.username}`, "contact", { sharedContact: c })}
      />
      <StarredMessagesModal
        open={starredOpen}
        onClose={() => setStarredOpen(false)}
        conversationId={activeConversation._id}
        onJump={(msg) => jumpToMessage(msg._id)}
      />
      <ReadReceiptsModal
        open={Boolean(readByMsg)}
        onClose={() => setReadByMsg(null)}
        message={readByMsg}
        members={activeConversation.members || []}
      />
      <ReportUserModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        reportedUser={reportTarget?.user}
        conversationId={activeConversation._id}
        message={reportTarget?.message}
      />
      <Modal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="Clear chat history?"
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => setClearOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setClearOpen(false);
                dispatch(clearConversationMessages(activeConversation._id, "me"));
              }}
            >
              Clear for me
            </Button>
            {(!isGroup || isGroupAdmin) && (
              <Button
                variant="danger"
                onClick={() => {
                  setClearOpen(false);
                  dispatch(clearConversationMessages(activeConversation._id, "everyone"));
                }}
              >
                Clear for everyone
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm text-muted">
          Clearing for yourself hides all existing messages in your view while keeping history intact for others.
        </p>
      </Modal>
    </>
  );
};

export default ChatWindow;
