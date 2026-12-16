import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { Forward, Trash2, X } from "lucide-react";
import { fetchActiveGroupMeeting, startOrJoinGroupMeeting } from "../../redux/actions/meetingActions";
import { findUserByUsername } from "../../redux/actions/userActions";
import MessageInput from "./MessageInput";
import { MAX_FORWARD } from "./ForwardMessageModal";
import ChatHeader from "./window/ChatHeader";
import { CallBanners, ChatNotices, PinnedBar } from "./window/ChatBanners";
import ChatSearchPanel from "./window/ChatSearchPanel";
import MessageList from "./window/MessageList";
import ChatDialogs from "./window/ChatDialogs";
import ChatTabs from "./window/ChatTabs";
import SharedFiles from "./SharedFiles";
import { ChannelNotesTasks } from "./ChannelNotesTasks";
import {
  addUserToGroup,
  createPollAction,
  sendMessageAction,
  uploadFileAction,
} from "../../redux/actions/chatActions";
import { sendTypingSignalSocket } from "../../services/socketService";
import { initiateCallAction } from "../../redux/actions/callActions";
import { blockUser, unblockUser } from "../../redux/actions/userActions";
import { createReminder } from "../../redux/actions/threadActions";
import { parsePoll, parseReminder } from "../../utils/slashCommands";
import { SHOW_CHAT_EVENT, isAdminOf, otherMemberOf } from "../../utils/chat";
import { useTranslation } from "../../i18n";
import { Button, IconButton, cn } from "../ui";

/** The open chat. */
const ConversationView = ({ onToggleUserInfo, onBack }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { activeConversation, messages, typingUsers } = useSelector((s) => s.chat);
  const { user: currentUser } = useSelector((s) => s.auth);
  const { users: allUsers, blockedUsers, blockedByUsers } = useSelector((s) => s.users);
  const { isCallInProgress, isReceivingCall, isMakingCall } = useSelector((s) => s.call);
  const huddles = useSelector((s) => s.workspaces.huddles);

  const listRef = useRef(null);
  const inputRef = useRef(null);

  const [tab, setTab] = useState("chat"); // "chat" | "shared" | "notes"
  const [searchOpen, setSearchOpen] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [activeGroupCall, setActiveGroupCall] = useState(null);
  const [dialog, setDialog] = useState(null); // { name, ...details }
  const [selected, setSelected] = useState(null); // null = not selecting
  const [dragging, setDragging] = useState(false);

  const isGroup = Boolean(activeConversation.isGroupChat);
  const isChannel = Boolean(activeConversation.isChannel);
  const isSaved = Boolean(activeConversation.isSaved);
  const isDirect = !isGroup && !isSaved;
  const archived = Boolean(activeConversation.archivedAt);
  const isGroupAdmin = isAdminOf(activeConversation, currentUser._id);

  const partner = isDirect ? otherMemberOf(activeConversation, currentUser._id) : null;
  const liveUser = partner && allUsers.find((u) => u._id === partner._id);
  const other = partner ? { ...partner, ...liveUser } : null;

  const otherBlockedByMe = Boolean(other && blockedUsers.includes(other._id));
  const isBlocked = Boolean(other && (otherBlockedByMe || (blockedByUsers || []).includes(other._id)));
  const adminsOnlyBlocked = Boolean(isGroup && activeConversation.onlyAdminsCanPost && !isGroupAdmin);

  // Switching chats drops anything that belonged to the previous one.
  useEffect(() => {
    setTab("chat");
    setSearchOpen(false);
    setReplyTo(null);
    setSelected(null);
    setDialog(null);
    setActiveGroupCall(null);
  }, [activeConversation._id]);

  useEffect(() => {
    const showChat = () => setTab("chat");
    window.addEventListener(SHOW_CHAT_EVENT, showChat);
    return () => window.removeEventListener(SHOW_CHAT_EVENT, showChat);
  }, []);

  const visibleMessages = useMemo(
    () => (otherBlockedByMe ? messages.filter((m) => m.sender?._id === currentUser._id) : messages),
    [messages, otherBlockedByMe, currentUser._id],
  );

  // Check if a group call is already live in this group.
  useEffect(() => {
    if (!isGroup) return;
    dispatch(fetchActiveGroupMeeting(activeConversation._id))
      .then((data) => setActiveGroupCall(data || null))
      .catch(() => setActiveGroupCall(null));
  }, [dispatch, activeConversation._id, isGroup]);

  const open = (name, details) => setDialog({ name, ...details });
  const close = () => setDialog(null);
  const jumpTo = (messageId) => {
    setTab("chat");
    listRef.current?.jumpTo(messageId);
  };

  // Searching belongs to the messages, so it brings them back first.
  const toggleSearch = () => {
    setSearchOpen((v) => tab !== "chat" || !v);
    setTab("chat");
  };

  const toggleBlock = () => {
    if (other) dispatch(otherBlockedByMe ? unblockUser(other._id) : blockUser(other._id));
  };

  const handleSend = (content, type = "text", extra = null) => {
    if ((content?.trim?.() || type !== "text") && !isBlocked && !adminsOnlyBlocked) {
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
        open("poll");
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
        const data = await dispatch(findUserByUsername(username));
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
      const data = await dispatch(startOrJoinGroupMeeting(activeConversation._id, "audio"));
      navigate(`/meet/${data.code}?autoJoin=1`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not start the huddle.");
    }
  };

  const handleCall = async (callType = "audio") => {
    if (isGroup) {
      try {
        const data = await dispatch(startOrJoinGroupMeeting(activeConversation._id, callType));
        navigate(`/meet/${data.code}`);
      } catch (err) {
        toast.error(err.response?.data?.message || "Could not start group call.");
      }
      return;
    }
    if (!other) return;
    if (isBlocked) {
      toast.warning("Cannot call blocked user.");
      return;
    }
    if (isCallInProgress || isReceivingCall || isMakingCall) {
      toast.warning("Already in a call.");
      return;
    }
    dispatch(initiateCallAction(other, currentUser, callType));
  };

  const toggleSelected = (message) =>
    setSelected((list) =>
      list.some((m) => m._id === message._id)
        ? list.filter((m) => m._id !== message._id)
        : list.length < MAX_FORWARD
          ? [...list, message]
          : list,
    );

  const typingNames = (typingUsers[activeConversation._id] || [])
    .filter((id) => id !== currentUser._id)
    .map((id) => activeConversation.members.find((x) => x._id === id)?.username || "Someone");

  let title;
  if (isSaved) title = t("chat.savedMessages");
  else if (isGroup) title = activeConversation.name || t("chat.newGroup");
  else if (other?.firstName && other?.lastName) title = `${other.firstName} ${other.lastName}`;
  else title = other?.username || t("chat.unknownUser");

  const onlineCount = activeConversation.members.filter(
    (m) => m._id === currentUser._id || m.online || allUsers.find((u) => u._id === m._id)?.online,
  ).length;
  const huddle = isChannel ? huddles[activeConversation._id] || activeGroupCall : null;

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
          setTab("chat");
          inputRef.current?.addFiles(e.dataTransfer.files);
        }}
      >
        {dragging && (
          <div className="pointer-events-none absolute inset-2 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-accent bg-surface/90 text-sm font-semibold text-accent">
            {t("chat.dropFiles")}
          </div>
        )}
        <ChatHeader
          conversation={activeConversation}
          currentUser={currentUser}
          other={other}
          title={title}
          isGroup={isGroup}
          isChannel={isChannel}
          isSaved={isSaved}
          isGroupAdmin={isGroupAdmin}
          isBlocked={isBlocked}
          otherBlockedByMe={otherBlockedByMe}
          archived={archived}
          typingNames={typingNames}
          onlineCount={onlineCount}
          onBack={onBack}
          onToggleInfo={onToggleUserInfo}
          searchOpen={searchOpen && tab === "chat"}
          onToggleSearch={toggleSearch}
          onHuddle={startHuddle}
          onCall={handleCall}
          callDisabled={!isGroup && (isCallInProgress || isReceivingCall || isMakingCall)}
          onBlockToggle={toggleBlock}
          onOpen={open}
        />

        <ChatTabs value={tab} onChange={setTab} />

        <div className="relative flex min-h-0 flex-1 flex-col">
          {/* Hidden rather than removed, so the scroll position and what you typed stay put. */}
          <div className={cn("flex min-h-0 flex-1 flex-col", tab !== "chat" && "invisible")}>
            <CallBanners
              isChannel={isChannel}
              huddleCount={huddle?.participantCount || 0}
              activeGroupCall={activeGroupCall}
              onHuddle={startHuddle}
            />
            <PinnedBar
              key={`pins-${activeConversation._id}`}
              conversation={activeConversation}
              canUnpin={!isGroup || isGroupAdmin}
              onJump={jumpTo}
            />
            {searchOpen && (
              <ChatSearchPanel
                key={`search-${activeConversation._id}`}
                conversation={activeConversation}
                onClose={() => setSearchOpen(false)}
                onJump={jumpTo}
              />
            )}
            <ChatNotices
              isBlocked={isBlocked}
              otherBlockedByMe={otherBlockedByMe}
              adminsOnlyBlocked={adminsOnlyBlocked}
              archived={archived}
              isChannel={isChannel}
              onUnblock={toggleBlock}
            />

            <MessageList
              key={activeConversation._id}
              ref={listRef}
              conversation={activeConversation}
              currentUser={currentUser}
              messages={visibleMessages}
              isGroupAdmin={isGroupAdmin}
              wallpaper={activeConversation.wallpaper || currentUser.chatWallpaper || "dots"}
              selected={selected}
              onStartSelect={(m) => setSelected([m])}
              onToggleSelect={toggleSelected}
              onReply={setReplyTo}
              onOpen={open}
            />

            {selected !== null && (
              <div className="mx-2 mb-1 flex items-center gap-2 rounded-2xl bg-elevated px-3 py-2 sm:mx-4">
                <IconButton size="sm" label={t("chat.cancelSelection")} onClick={() => setSelected(null)}>
                  <X size={17} />
                </IconButton>
                <span className="flex-1 text-sm font-semibold text-ink">
                  {t("chat.selectedCount", { count: selected.length })}
                </span>
                <Button
                  size="sm"
                  variant="soft"
                  startIcon={<Forward size={15} />}
                  disabled={!selected.length}
                  onClick={() => open("forward")}
                >
                  {t("chat.forward")}
                </Button>
                <Button
                  size="sm"
                  variant="danger-soft"
                  startIcon={<Trash2 size={15} />}
                  disabled={!selected.length}
                  onClick={() => open("bulkDelete")}
                >
                  {t("chat.delete")}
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
              onTyping={(typing) => sendTypingSignalSocket(activeConversation._id, typing)}
              onOpenPoll={() => open("poll")}
              onOpenSchedule={(text) => open("schedule", { text: text || "" })}
              onOpenShare={(tab) => open("share", { tab })}
              disabled={isBlocked || adminsOnlyBlocked || archived}
              disabledReason={
                archived ? t("chat.archivedShort") : adminsOnlyBlocked ? t("chat.adminsOnlyShort") : undefined
              }
            />
          </div>
          {tab !== "chat" && (
            <div role="tabpanel" className="scroll-thin absolute inset-0 overflow-y-auto p-4 sm:p-6">
              <div className="mx-auto max-w-2xl">
                {tab === "shared" ? (
                  <SharedFiles key={activeConversation._id} conversationId={activeConversation._id} />
                ) : (
                  <ChannelNotesTasks key={activeConversation._id} conversation={activeConversation} />
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <ChatDialogs
        dialog={dialog}
        onClose={close}
        conversation={activeConversation}
        currentUser={currentUser}
        isGroup={isGroup}
        isGroupAdmin={isGroupAdmin}
        replyTo={replyTo}
        selected={selected}
        onSelectionDone={() => setSelected(null)}
        onSend={handleSend}
        onJump={jumpTo}
      />
    </>
  );
};

const ChatWindow = (props) => {
  const conversationId = useSelector((s) => s.chat.activeConversation?._id);
  return conversationId ? <ConversationView {...props} /> : null;
};

export default ChatWindow;
