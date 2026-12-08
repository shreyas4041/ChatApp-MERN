import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowDown,
  ArrowLeft,
  Archive,
  AtSign,
  Ban,
  Bell,
  BellOff,
  Clock,
  Download,
  Flag,
  Forward,
  Hash,
  Headphones,
  Image as ImageIcon,
  Lock,
  Settings,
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
  UserPlus,
} from "lucide-react";
import api from "../../api";
import MessageItem from "./MessageItem";
import MessageInput from "./MessageInput";
import GroupInfoModal from "./GroupInfoModal";
import AddMemberModal from "./AddMemberModal";
import BlockedUsersList from "../BlockUserList/BlockedUsersList";
import PollModal from "./PollModal";
import ScheduleMessageModal from "./ScheduleMessageModal";
import LocationContactModal from "./LocationContactModal";
import StarredMessagesModal from "./StarredMessagesModal";
import ReadReceiptsModal from "./ReadReceiptsModal";
import ReportUserModal from "../Safety/ReportUserModal";
import { Alert, Avatar, Button, Chip, IconButton, Menu, MenuDivider, MenuItem, Modal, Skeleton, cn } from "../ui";
import {
  accessOrCreateConversation,
  addUserToGroup,
  clearConversationMessages,
  createPollAction,
  getConversationMessages,
  deleteMessages,
  exportChat,
  forwardMessagesAction,
  markUnreadFrom,
  setNotifyLevel,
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
import { createReminder, openThread } from "../../redux/actions/threadActions";
import ForwardMessageModal, { MAX_FORWARD } from "./ForwardMessageModal";
import PendingMessages from "./PendingMessages";
import ReminderModal from "./ReminderModal";
import WallpaperModal from "./WallpaperModal";
import { parsePoll, parseReminder } from "../../utils/slashCommands";
import { titleOf } from "../../utils/chat";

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

const UnreadDivider = () => (
  <div className="my-3 flex items-center gap-3" data-unread-divider>
    <span className="h-px flex-1 bg-orange/50" />
    <span className="text-[11px] font-semibold uppercase tracking-wider text-orange">New messages</span>
    <span className="h-px flex-1 bg-orange/50" />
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
  const huddles = useSelector((s) => s.workspaces.huddles);
  const unreadMarker = useSelector((s) => s.chat.unreadMarker);
  const outboxCount = useSelector((s) => s.chat.outbox?.length || 0);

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
  const [addPeopleOpen, setAddPeopleOpen] = useState(false);
  const [isBlockedUsersOpen, setBlockedUsersOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [scheduleState, setScheduleState] = useState({ open: false, text: "" });
  const [shareModal, setShareModal] = useState({ open: false, tab: "location" });
  const [starredOpen, setStarredOpen] = useState(false);
  const [readByMsg, setReadByMsg] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [initialScrollDone, setInitialScrollDone] = useState(false);
  const [selected, setSelected] = useState(null); // null = not selecting
  const [forwardOpen, setForwardOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [remindFor, setRemindFor] = useState(null);
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [scrolledUp, setScrolledUp] = useState(false);
  const [newBelow, setNewBelow] = useState(0);
  const [firstUnreadId, setFirstUnreadId] = useState(null);
  const inputRef = useRef(null);
  const markerDoneRef = useRef(null);

  const isGroup = Boolean(activeConversation?.isGroupChat);
  const isChannel = Boolean(activeConversation?.isChannel);
  const archived = Boolean(activeConversation?.archivedAt);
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
        prevMsg.botName !== msg.botName ||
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
    const mine = last?.sender?._id === currentUser._id && !last?.botName;
    if (initialScrollDone && !mine && !nearBottom) setNewBelow((n) => n + 1);
    if (!initialScrollDone || mine || nearBottom) {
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
    setSelected(null);
    setScrolledUp(false);
    setNewBelow(0);
    setFirstUnreadId(null);
    setRemindFor(null);
    markerDoneRef.current = null;
  }, [activeConversation?._id]);

  // Remember where the unread messages started when the chat was opened.
  useEffect(() => {
    const id = activeConversation?._id;
    if (!id || markerDoneRef.current === id || unreadMarker?.conversationId !== id) return;
    if (!messages.length || (messages[0].conversation?._id || messages[0].conversation) !== id) return;
    markerDoneRef.current = id;
    let remaining = unreadMarker.count;
    let first = null;
    for (let i = messages.length - 1; i >= 0 && remaining > 0; i -= 1) {
      if (messages[i].sender?._id !== currentUser._id) {
        first = messages[i]._id;
        remaining -= 1;
      }
    }
    setFirstUnreadId(first);
  }, [messages, unreadMarker, activeConversation?._id, currentUser._id]);

  // A message waiting to be sent should be visible.
  useEffect(() => {
    if (outboxCount) messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [outboxCount]);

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

  const handleFileUpload = (file, extra = {}) => {
    if (isBlocked || adminsOnlyBlocked || archived) return toast.warning("Sending attachments is disabled.");
    return dispatch(uploadFileAction(file, activeConversation._id, extra));
  };

  // Slash commands. Returns true when the input should be cleared.
  const handleCommand = async ({ name, args }) => {
    if (name === "remind") {
      const parsed = parseReminder(args);
      if (!parsed) {
        toast.info("Try: /remind in 10m stand up");
        return false;
      }
      return Boolean(
        await dispatch(
          createReminder({ conversationId: activeConversation._id, remindAt: parsed.when, note: parsed.note }),
        ),
      );
    }
    if (name === "poll") {
      if (!args) {
        setPollOpen(true);
        return true;
      }
      const poll = parsePoll(args);
      if (!poll) {
        toast.info("Try: /poll Lunch? | Pizza | Salad");
        return false;
      }
      try {
        await dispatch(createPollAction({ conversationId: activeConversation._id, ...poll }));
        return true;
      } catch (err) {
        toast.error(err.response?.data?.message || "Could not create the poll.");
        return false;
      }
    }
    if (name === "invite") {
      const username = args.replace(/^@/, "").trim().toLowerCase();
      if (!isGroup) {
        toast.info("/invite works in groups and channels.");
        return false;
      }
      if (!username) {
        toast.info("Try: /invite @username");
        return false;
      }
      try {
        const { data } = await api.get(`/users?search=${encodeURIComponent(username)}`);
        const person = (data.users || data).find((u) => u.username?.toLowerCase() === username);
        if (!person) {
          toast.error(`No user called @${username}.`);
          return false;
        }
        await dispatch(addUserToGroup(activeConversation._id, person._id));
        toast.success(`@${username} added.`);
        return true;
      } catch (err) {
        toast.error(err.response?.data?.message || "Could not add them.");
        return false;
      }
    }
    return false;
  };

  const startHuddle = async () => {
    try {
      const { data } = await api.post(`/meetings/group/${activeConversation._id}`, { callType: "audio" });
      navigate(`/meet/${data.code}?autoJoin=1`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not start the huddle.");
    }
  };

  const toggleSelected = (message) =>
    setSelected((list) =>
      list.some((m) => m._id === message._id)
        ? list.filter((m) => m._id !== message._id)
        : list.length < MAX_FORWARD
          ? [...list, message]
          : list,
    );

  const jumpToLatest = async () => {
    setNewBelow(0);
    const newestId = activeConversation.lastMessage?._id;
    // After jumping to old history the newest messages may not be loaded.
    if (newestId && !messages.some((m) => m._id === newestId)) {
      await dispatch(getConversationMessages(activeConversation._id));
    }
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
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
  const huddle = isChannel ? huddles[activeConversation._id] || activeGroupCall : null;
  const huddleCount = huddle?.participantCount || 0;
  const wallpaper = activeConversation.wallpaper || currentUser.chatWallpaper || "default";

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
      <div
        className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDragging(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(false);
          inputRef.current?.addFiles(e.dataTransfer.files);
        }}
      >
        {dragging && (
          <div className="pointer-events-none absolute inset-2 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-accent bg-surface/90 text-sm font-semibold text-accent">
            Drop files to attach them
          </div>
        )}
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
                {isChannel &&
                  (activeConversation.visibility === "private" ? (
                    <Lock size={17} className="shrink-0 text-muted" />
                  ) : (
                    <Hash size={18} className="shrink-0 text-muted" />
                  ))}
                <span className="truncate text-lg font-semibold tracking-tight text-ink sm:text-[22px]">
                  {headerName}
                </span>
                {archived && <Archive size={14} className="shrink-0 text-muted" />}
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
                    {activeConversation.topic && ` · ${activeConversation.topic}`}
                  </span>
                ) : (
                  other && (
                    <span className={other.online ? "text-success" : "text-muted"}>
                      {other.online
                        ? "online"
                        : other.lastSeen
                          ? `last seen ${new Date(other.lastSeen).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                          : "offline"}
                      {other.status?.text || other.status?.emoji ? (
                        <span className="text-muted">
                          {" · "}
                          {other.status.emoji} {other.status.text}
                        </span>
                      ) : null}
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
          {isGroupAdmin && !archived && (
            <IconButton label="Add people" className="hidden sm:inline-flex" onClick={() => setAddPeopleOpen(true)}>
              <UserPlus size={20} strokeWidth={1.8} />
            </IconButton>
          )}
          {isChannel ? (
            <button
              type="button"
              onClick={startHuddle}
              disabled={archived}
              title="Start or join huddle"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-elevated px-3 text-xs font-semibold text-ink ring-1 ring-line transition hover:bg-surface disabled:opacity-50"
            >
              <Headphones size={16} strokeWidth={1.8} />
              <span className="hidden sm:inline">Huddle</span>
            </button>
          ) : (
            <>
              <IconButton label={isGroup ? "Group voice call" : "Voice call"} onClick={() => handleCall("audio")} disabled={callDisabled}>
                <Phone size={20} strokeWidth={1.8} />
              </IconButton>
              <IconButton label={isGroup ? "Group video call" : "Video call"} onClick={() => handleCall("video")} disabled={callDisabled}>
                <Video size={21} strokeWidth={1.8} />
              </IconButton>
            </>
          )}
          <IconButton label="More options" onClick={(e) => setAnchorEl(e.currentTarget)}>
            <MoreVertical size={20} strokeWidth={1.8} />
          </IconButton>

          <Menu open={Boolean(anchorEl)} anchorEl={anchorEl} onClose={handleMenuClose} className="w-72">
            <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
              {isChannel ? "Channel" : isGroup ? "Group" : "Chat"}
            </p>
            <MenuItem icon={<Info size={17} />} onClick={() => onToggleUserInfo && onToggleUserInfo()}>
              {isGroup ? "Files and members" : "Contact info"}
            </MenuItem>
            {isGroupAdmin && !archived && (
              <MenuItem icon={<UserPlus size={17} />} onClick={() => setAddPeopleOpen(true)}>
                Add people
              </MenuItem>
            )}
            {isGroup && (
              <MenuItem
                icon={isChannel ? <Settings size={17} /> : <Users size={17} />}
                onClick={() => setGroupInfoOpen(true)}
              >
                {isChannel ? "Channel settings" : "Manage group"}
              </MenuItem>
            )}

            <MenuDivider />
            <p className="px-3 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Notifications &amp; Privacy
            </p>
            {isGroup && (
              <div className="px-3 py-1.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <AtSign size={15} className="text-muted" /> Notify
                  </span>
                  <span className="text-[11px] font-medium text-accent">
                    {activeConversation.notifyLevel === "mentions"
                      ? "Mentions only"
                      : activeConversation.notifyLevel === "off"
                        ? "Nothing"
                        : "Every message"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-elevated p-1 text-[11px]">
                  {[
                    ["all", "All"],
                    ["mentions", "Mentions"],
                    ["off", "None"],
                  ].map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => dispatch(setNotifyLevel(activeConversation._id, val))}
                      className={cn(
                        "rounded-lg py-1 font-medium transition",
                        (activeConversation.notifyLevel || "all") === val
                          ? "bg-accent text-on-accent shadow-sm"
                          : "text-muted hover:text-ink",
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(!isGroup || isGroupAdmin) && (
              <div className="px-3 py-1.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <Timer size={15} className="text-muted" /> Disappearing
                  </span>
                  <span className="text-[11px] text-muted">
                    {DISAPPEARING_OPTIONS.find((o) => o.seconds === (activeConversation.disappearingDuration || 0))?.label || "Off"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-elevated p-1 text-[11px]">
                  {[
                    [0, "Off"],
                    [30, "30 sec"],
                    [300, "5 min"],
                    [3600, "1 hour"],
                    [86400, "24 hrs"],
                    [604800, "7 days"],
                  ].map(([sec, lbl]) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => dispatch(setDisappearingDuration(activeConversation._id, sec))}
                      className={cn(
                        "rounded-lg py-1 font-medium transition",
                        (activeConversation.disappearingDuration || 0) === sec
                          ? "bg-accent text-on-accent shadow-sm"
                          : "text-muted hover:text-ink",
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <MenuItem
              icon={activeConversation.isMuted ? <Bell size={17} /> : <BellOff size={17} />}
              onClick={() => dispatch(muteConversation(activeConversation._id, !activeConversation.isMuted))}
            >
              <span className="flex flex-1 items-center justify-between">
                <span>{activeConversation.isMuted ? "Unmute chat" : "Mute chat"}</span>
                <span className="text-[11px] text-muted">{activeConversation.isMuted ? "On" : "Off"}</span>
              </span>
            </MenuItem>
            <MenuItem icon={<Star size={17} />} onClick={() => setStarredOpen(true)}>
              Starred messages
            </MenuItem>
            <MenuItem icon={<Clock size={17} />} onClick={() => setScheduleState({ open: true, text: "" })}>
              Scheduled messages
            </MenuItem>

            <MenuDivider />
            <p className="px-3 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Customization &amp; Data
            </p>
            <MenuItem icon={<ImageIcon size={17} />} onClick={() => setWallpaperOpen(true)}>
              <span className="flex flex-1 items-center justify-between">
                <span>Wallpaper</span>
                {activeConversation.wallpaper && (
                  <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] capitalize text-muted">
                    {activeConversation.wallpaper}
                  </span>
                )}
              </span>
            </MenuItem>
            <MenuItem
              icon={<Download size={17} />}
              onClick={() =>
                dispatch(exportChat(activeConversation._id, "txt", titleOf(activeConversation, currentUser._id)))
              }
            >
              Export chat (text)
            </MenuItem>
            <MenuItem
              icon={<Download size={17} />}
              onClick={() =>
                dispatch(exportChat(activeConversation._id, "json", titleOf(activeConversation, currentUser._id)))
              }
            >
              Export chat (JSON)
            </MenuItem>

            <MenuDivider />
            <MenuItem icon={<Trash2 size={17} />} danger onClick={handleClearChat}>
              Clear chat
            </MenuItem>
            {!isGroup && (
              <>
                <MenuItem icon={<Ban size={17} />} danger onClick={handleBlockToggle}>
                  {otherBlockedByMe ? "Unblock user" : "Block user"}
                </MenuItem>
                <MenuItem icon={<Flag size={17} />} danger onClick={() => setReportTarget({ user: other })}>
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

        {isChannel && huddleCount > 0 && (
          <div className="mx-3 mb-2 flex items-center justify-between gap-3 rounded-2xl bg-success/15 px-4 py-2 text-sm sm:mx-5">
            <span className="flex items-center gap-2 font-semibold text-ink">
              <Headphones size={16} /> Huddle: {huddleCount} in the room
            </span>
            <Button size="sm" onClick={startHuddle}>
              Join
            </Button>
          </div>
        )}

        {!isChannel && activeGroupCall && (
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

        {adminsOnlyBlocked && !archived && (
          <Alert tone="info" className="mx-3 mt-2">
            Only {isChannel ? "channel" : "group"} admins can send messages here.
          </Alert>
        )}
        {archived && (
          <Alert tone="info" className="mx-3 mt-2">
            This channel is archived. You can read it, but not post.
          </Alert>
        )}

        <div
          ref={containerRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const fromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            stickToBottomRef.current = fromBottom < 120;
            setScrolledUp(fromBottom > 300);
            if (fromBottom < 120) setNewBelow(0);
          }}
          onLoadCapture={() => {
            const el = containerRef.current;
            if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
          }}
          onLoadedMetadataCapture={() => {
            const el = containerRef.current;
            if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
          }}
          className={`scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-4 sm:px-6 wallpaper-${wallpaper}`}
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
                  <React.Fragment key={msg._id || `m-${gi}-${mi}`}>
                    {msg._id === firstUnreadId && <UnreadDivider />}
                  <MessageItem
                    message={msg}
                    isOwnMessage={msg.sender?._id === currentUser._id && !msg.botName}
                    isPinned={pinnedIds.has(String(msg._id))}
                    isAdmin={isGroupAdmin}
                    highlighted={highlightedId === msg._id}
                    onReply={(m) => setReplyTo(m)}
                    onJumpToMessage={jumpToMessage}
                    onTogglePin={(id) => dispatch(togglePinMessage(activeConversation._id, id))}
                    onShowReadBy={(m) => setReadByMsg(m)}
                    onReportMessage={(m) => setReportTarget({ user: m.sender, message: m })}
                    onMessageContact={(uid) => dispatch(accessOrCreateConversation(uid))}
                    onOpenThread={(m) => dispatch(openThread(m._id, activeConversation._id))}
                    onRemind={setRemindFor}
                    onMarkUnread={(m) => {
                      setFirstUnreadId(m._id);
                      dispatch(markUnreadFrom(activeConversation._id, m._id));
                    }}
                    onStartSelect={(m) => setSelected([m])}
                    selecting={selected !== null}
                    selected={Boolean(selected?.some((m) => m._id === msg._id))}
                    onToggleSelect={toggleSelected}
                  />
                  </React.Fragment>
                ))}
              </React.Fragment>
            ))
          )}
          <PendingMessages conversationId={activeConversation._id} />
          <div ref={messagesEndRef} />
        </div>

        {scrolledUp && (
          <div className="relative z-10 h-0">
            <button
              type="button"
              onClick={jumpToLatest}
              aria-label="Jump to latest message"
              className="absolute bottom-3 right-4 flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-semibold text-accent shadow-float"
            >
              <ArrowDown size={17} />
              {newBelow > 0 && `${newBelow} new`}
            </button>
          </div>
        )}

        {selected !== null && (
          <div className="mx-2 mb-1 flex items-center gap-2 rounded-2xl bg-elevated px-3 py-2 sm:mx-4">
            <IconButton size="sm" label="Cancel selection" onClick={() => setSelected(null)}>
              <X size={17} />
            </IconButton>
            <span className="flex-1 text-sm font-semibold text-ink">{selected.length} selected</span>
            <Button
              size="sm"
              variant="soft"
              startIcon={<Forward size={15} />}
              disabled={!selected.length}
              onClick={() => setForwardOpen(true)}
            >
              Forward
            </Button>
            <Button
              size="sm"
              variant="danger-soft"
              startIcon={<Trash2 size={15} />}
              disabled={!selected.length}
              onClick={() => setBulkDeleteOpen(true)}
            >
              Delete
            </Button>
          </div>
        )}

        <MessageInput
          ref={inputRef}
          onCommand={handleCommand}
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
          disabled={isBlocked || adminsOnlyBlocked || archived}
          disabledReason={
            archived ? "This channel is archived" : adminsOnlyBlocked ? "Only admins can post here" : undefined
          }
        />
      </div>

      {forwardOpen && (
        <ForwardMessageModal
          open
          messageCount={selected?.length || 1}
          onClose={() => setForwardOpen(false)}
          onSelect={(targets) => {
            setForwardOpen(false);
            // Keep the original order, whatever order they were ticked in.
            const ordered = [...selected].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            dispatch(forwardMessagesAction(ordered, targets));
            setSelected(null);
          }}
        />
      )}
      <Modal
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title={`Delete ${selected?.length || 0} message(s)?`}
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => setBulkDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setBulkDeleteOpen(false);
                dispatch(deleteMessages(selected, "me"));
                setSelected(null);
              }}
            >
              Delete for me
            </Button>
            {selected?.every((m) => m.sender?._id === currentUser._id) && (
              <Button
                variant="danger"
                onClick={() => {
                  setBulkDeleteOpen(false);
                  dispatch(deleteMessages(selected, "everyone"));
                  setSelected(null);
                }}
              >
                Delete for everyone
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm text-muted">You can delete for everyone only when every selected message is yours.</p>
      </Modal>
      {remindFor && <ReminderModal message={remindFor} onClose={() => setRemindFor(null)} />}
      <WallpaperModal
        open={wallpaperOpen}
        onClose={() => setWallpaperOpen(false)}
        conversation={activeConversation}
      />

      {isGroup && (
        <AddMemberModal
          open={addPeopleOpen}
          onClose={() => setAddPeopleOpen(false)}
          conversation={activeConversation}
        />
      )}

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
