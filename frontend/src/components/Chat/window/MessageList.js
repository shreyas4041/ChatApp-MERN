import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useDispatch, useSelector } from "react-redux";
import { ArrowDown } from "lucide-react";
import MessageItem from "../MessageItem";
import PendingMessages from "../PendingMessages";
import {
  accessOrCreateConversation,
  getConversationMessages,
  getMessagesAround,
  getOlderConversationMessages,
  markUnreadFrom,
  togglePinMessage,
} from "../../../redux/actions/chatActions";
import { openThread } from "../../../redux/actions/threadActions";
import { SHOW_ALL, WINDOW_STEP, startsNewGroup, windowStart } from "../../../utils/messageWindow";
import { useTranslation } from "../../../i18n";
import { Button, Skeleton } from "../../ui";

const DateSeparator = ({ date, t }) => {
  const day = new Date(date);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  let label;
  if (day.toDateString() === today.toDateString()) label = t("chat.today");
  else if (day.toDateString() === yesterday.toDateString()) label = t("chat.yesterday");
  else {
    label = day.toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(day.getFullYear() !== today.getFullYear() && { year: "numeric" }),
    });
  }
  return (
    <div className="my-4 flex justify-center">
      <span className="rounded-full bg-elevated px-3 py-1 text-[11px] font-semibold text-muted">{label}</span>
    </div>
  );
};

const UnreadDivider = ({ label }) => (
  <div className="my-3 flex items-center gap-3" data-unread-divider>
    <span className="h-px flex-1 bg-orange/50" />
    <span className="text-[11px] font-semibold uppercase tracking-wider text-orange">{label}</span>
    <span className="h-px flex-1 bg-orange/50" />
  </div>
);

const MsgSkeleton = () => (
  <div className="mb-4 flex gap-3 px-1">
    <Skeleton className="h-8 w-8 rounded-full" />
    <Skeleton className="h-12 w-1/2 rounded-2xl" />
  </div>
);

/**
 * The scrolling history of one chat. Mount it with `key={conversation._id}` so
 * scroll state starts fresh for every chat. The ref exposes `jumpTo(id)`.
 */
const MessageList = forwardRef(
  (
    {
      conversation,
      currentUser,
      messages,
      isGroupAdmin,
      wallpaper,
      selected,
      onStartSelect,
      onToggleSelect,
      onReply,
      onOpen,
    },
    ref,
  ) => {
    const dispatch = useDispatch();
    const { t } = useTranslation();
    const { loadingMessages, loadingOlderMessages, hasMoreOlderMessages, unreadMarker } = useSelector(
      (s) => s.chat,
    );
    const outboxCount = useSelector((s) => s.chat.outbox?.length || 0);

    const endRef = useRef(null);
    const containerRef = useRef(null);
    const restoreRef = useRef(null); // scroll position to keep when content is added above
    const lastMessageIdRef = useRef(null);
    const stickToBottomRef = useRef(true);
    const markerDoneRef = useRef(false);

    const [anchorId, setAnchorId] = useState(null);
    const [highlightedId, setHighlightedId] = useState(null);
    const [initialScrollDone, setInitialScrollDone] = useState(false);
    const [scrolledUp, setScrolledUp] = useState(false);
    const [newBelow, setNewBelow] = useState(0);
    const [firstUnreadId, setFirstUnreadId] = useState(null);

    let start = windowStart(messages, anchorId);
    // The first unread message is always on screen.
    const unreadIndex = firstUnreadId ? messages.findIndex((m) => m._id === firstUnreadId) : -1;
    if (unreadIndex >= 0 && unreadIndex < start) start = unreadIndex;

    useLayoutEffect(() => {
      const container = containerRef.current;
      if (container && restoreRef.current) {
        const { height, top } = restoreRef.current;
        container.scrollTop = container.scrollHeight - height + top;
        restoreRef.current = null;
      }
    }, [messages, start]);

    // A request that brought nothing back must not block the next one.
    useEffect(() => {
      if (!loadingOlderMessages) restoreRef.current = null;
    }, [loadingOlderMessages]);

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
        endRef.current?.scrollIntoView?.({ behavior: initialScrollDone ? "smooth" : "auto" });
        if (!initialScrollDone) setInitialScrollDone(true);
      }
    }, [messages, loadingOlderMessages, currentUser._id, initialScrollDone]);

    // Remember where the unread messages started when the chat was opened.
    useEffect(() => {
      const id = conversation._id;
      if (markerDoneRef.current || unreadMarker?.conversationId !== id) return;
      if (!messages.length || (messages[0].conversation?._id || messages[0].conversation) !== id) return;
      markerDoneRef.current = true;
      let remaining = unreadMarker.count;
      let first = null;
      for (let i = messages.length - 1; i >= 0 && remaining > 0; i -= 1) {
        if (messages[i].sender?._id !== currentUser._id) {
          first = messages[i]._id;
          remaining -= 1;
        }
      }
      setFirstUnreadId(first);
    }, [messages, unreadMarker, conversation._id, currentUser._id]);

    // A message waiting to be sent should be visible.
    useEffect(() => {
      if (outboxCount) endRef.current?.scrollIntoView?.({ behavior: "smooth" });
    }, [outboxCount]);

    const loadOlder = useCallback(() => {
      const container = containerRef.current;
      const position = container ? { height: container.scrollHeight, top: container.scrollTop } : null;
      // First show what is already loaded, then ask the server for more.
      if (start > 0) {
        restoreRef.current = position;
        setAnchorId(messages[Math.max(0, start - WINDOW_STEP)]._id);
        return;
      }
      if (loadingOlderMessages || !hasMoreOlderMessages || !messages[0]?.timestamp) return;
      restoreRef.current = position;
      setAnchorId(SHOW_ALL);
      dispatch(getOlderConversationMessages(conversation._id, messages[0].timestamp));
    }, [start, messages, loadingOlderMessages, hasMoreOlderMessages, dispatch, conversation._id]);

    const onScroll = (e) => {
      const el = e.currentTarget;
      const fromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const atBottom = fromBottom < 120;
      stickToBottomRef.current = atBottom;
      setScrolledUp(fromBottom > 300);
      if (atBottom) {
        setNewBelow(0);
        setAnchorId(null);
      } else if (!anchorId && messages[start]) {
        setAnchorId(messages[start]._id);
      }
      if (el.scrollTop < 50 && !restoreRef.current) loadOlder();
    };

    const keepAtBottom = () => {
      const el = containerRef.current;
      if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
    };

    const scrollToMessage = useCallback((messageId) => {
      const el = containerRef.current?.querySelector(`[data-message-id="${messageId}"]`);
      if (!el) return false;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedId(messageId);
      setTimeout(() => setHighlightedId(null), 1800);
      return true;
    }, []);

    const jumpTo = useCallback(
      async (messageId) => {
        if (!messageId || scrollToMessage(messageId)) return;
        const index = messages.findIndex((m) => m._id === messageId);
        if (index >= 0) {
          setAnchorId(messages[Math.max(0, index - 10)]._id);
        } else {
          setAnchorId(SHOW_ALL);
          await dispatch(getMessagesAround(conversation._id, messageId));
        }
        setTimeout(() => scrollToMessage(messageId), 80);
      },
      [messages, scrollToMessage, dispatch, conversation._id],
    );

    useImperativeHandle(ref, () => ({ jumpTo }), [jumpTo]);

    const jumpToLatest = async () => {
      setNewBelow(0);
      setAnchorId(null);
      const newestId = conversation.lastMessage?._id;
      // After jumping to old history the newest messages may not be loaded.
      if (newestId && !messages.some((m) => m._id === newestId)) {
        await dispatch(getConversationMessages(conversation._id));
      }
      setTimeout(() => endRef.current?.scrollIntoView?.({ behavior: "smooth" }), 50);
    };

    const pinnedIds = new Set(
      (conversation.pinnedMessages || []).filter((p) => p?.message).map((p) => String(p.message._id || p.message)),
    );

    return (
      <>
        <div
          ref={containerRef}
          onScroll={onScroll}
          onLoadCapture={keepAtBottom}
          onLoadedMetadataCapture={keepAtBottom}
          className={`scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-4 sm:px-6 wallpaper-${wallpaper}`}
        >
          <div className="mx-auto w-full max-w-4xl">
            {loadingOlderMessages && (
              <div className="py-1">
                <MsgSkeleton />
                <MsgSkeleton />
              </div>
            )}
            {!loadingOlderMessages && (start > 0 || hasMoreOlderMessages) && messages.length > 0 && (
              <div className="flex justify-center pb-3">
                <Button size="sm" variant="ghost" onClick={loadOlder}>
                  {t("chat.loadOlder")}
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
              <p className="py-16 text-center text-muted">{t("chat.empty")}</p>
            ) : (
              messages.slice(start).map((message, i) => {
                const previous = i > 0 ? messages[start + i - 1] : null;
                const newDay =
                  !previous ||
                  new Date(previous.timestamp).toDateString() !== new Date(message.timestamp).toDateString();
                const shown = startsNewGroup(message, previous)
                  ? message
                  : { ...message, showAvatar: false, showTimestamp: false };
                return (
                  <React.Fragment key={message._id}>
                    {newDay && <DateSeparator date={message.timestamp} t={t} />}
                    {message._id === firstUnreadId && <UnreadDivider label={t("chat.newMessages")} />}
                    <MessageItem
                      message={shown}
                      isOwnMessage={message.sender?._id === currentUser._id && !message.botName}
                      isPinned={pinnedIds.has(String(message._id))}
                      isAdmin={isGroupAdmin}
                      highlighted={highlightedId === message._id}
                      onReply={onReply}
                      onJumpToMessage={jumpTo}
                      onTogglePin={(id) => dispatch(togglePinMessage(conversation._id, id))}
                      onShowReadBy={(m) => onOpen("readBy", { message: m })}
                      onReportMessage={(m) => onOpen("report", { user: m.sender, message: m })}
                      onMessageContact={(uid) => dispatch(accessOrCreateConversation(uid))}
                      onOpenThread={(m) => dispatch(openThread(m._id, conversation._id))}
                      onRemind={(m) => onOpen("remind", { message: m })}
                      onMarkUnread={(m) => {
                        setFirstUnreadId(m._id);
                        dispatch(markUnreadFrom(conversation._id, m._id));
                      }}
                      onStartSelect={onStartSelect}
                      selecting={selected !== null}
                      selected={Boolean(selected?.some((m) => m._id === message._id))}
                      onToggleSelect={onToggleSelect}
                    />
                  </React.Fragment>
                );
              })
            )}
            <PendingMessages conversationId={conversation._id} />
            <div ref={endRef} />
          </div>
        </div>

        {scrolledUp && (
          <div className="relative z-10 h-0">
            <button
              type="button"
              onClick={jumpToLatest}
              aria-label={t("chat.jumpLatest")}
              className="absolute bottom-3 right-4 flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-semibold text-accent shadow-float"
            >
              <ArrowDown size={17} />
              {newBelow > 0 && t("chat.newCount", { count: newBelow })}
            </button>
          </div>
        )}
      </>
    );
  },
);
MessageList.displayName = "MessageList";

export default MessageList;
