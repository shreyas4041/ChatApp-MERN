import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { CalendarDays, SendHorizontal, Video } from "lucide-react";
import { fetchMeetingChat, fetchMeetingChats, postMeetingChatMessage } from "../../redux/actions/meetingActions";
import { getSocket } from "../../services/socketService";
import { useTranslation } from "../../i18n";
import { formatListTime } from "../../utils/chat";
import { Button, IconButton, Modal, Spinner, cn } from "../ui";

const nameOf = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || "";

const merge = (a, b) => [...new Map([...a, ...b].map((m) => [m.id, m])).values()];

// Runs `handler` for every meeting message that reaches this user.
const useMeetingMessages = (handler) => {
  useEffect(() => {
    let socket;
    try {
      socket = getSocket();
    } catch {
      return undefined; // not connected: everything still loads over HTTP
    }
    socket.on("meetingChatMessage", handler);
    return () => socket.off("meetingChatMessage", handler);
  }, [handler]);
};

/** The sidebar list of meetings that have a chat. */
export const MeetingChatList = ({ query, onOpen }) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const currentUserId = useSelector((s) => s.auth.user?._id);
  const [chats, setChats] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    dispatch(fetchMeetingChats())
      .then((data) => {
        setChats(data);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [dispatch]);
  useEffect(() => {
    load();
  }, [load]);
  useMeetingMessages(load);

  const note = (text) => <p className="px-6 py-14 text-center text-sm text-muted">{text}</p>;
  if (failed && !chats) return note(t("meetChat.loadFailed"));
  if (!chats) {
    return (
      <div className="grid place-items-center py-14 text-accent">
        <Spinner />
      </div>
    );
  }

  const term = query.trim().toLowerCase();
  const rows = chats.filter((c) => c.title.toLowerCase().includes(term));
  if (!rows.length) return note(t(term ? "side.noMatch" : "side.noMeetingChats"));

  return rows.map((chat) => {
    const { user, text, timestamp } = chat.lastMessage;
    const who = user?._id === currentUserId ? t("side.you") : `${user?.username}:`;
    return (
      <button
        key={chat.code}
        type="button"
        onClick={() => onOpen(chat)}
        className="mb-0.5 flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition hover:bg-elevated/60"
      >
        <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-accent text-on-accent">
          <CalendarDays size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="flex-1 truncate text-sm font-semibold text-ink">{chat.title}</span>
            <span className="shrink-0 text-[11px] text-faint">{formatListTime(timestamp)}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {who} {text}
          </span>
        </span>
      </button>
    );
  });
};

/** One meeting's chat, readable and writable after the meeting too. */
export const MeetingChatModal = ({ chat, onClose }) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentUserId = useSelector((s) => s.auth.user?._id);
  const [messages, setMessages] = useState(null);
  const [status, setStatus] = useState(chat.status);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    dispatch(fetchMeetingChat(chat.code))
      .then((data) => {
        if (cancelled) return;
        setStatus(data.status);
        // Keep anything that arrived live while this was loading.
        setMessages((live) => merge(data.messages, live || []));
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(err.response?.data?.message || t("meetChat.loadFailed"));
        onClose();
      });
    return () => {
      cancelled = true;
    };
    // Load once per meeting; `t` and `onClose` change identity on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.code, dispatch]);

  useMeetingMessages(
    useCallback(
      (message) => {
        if (message.code === chat.code) setMessages((list) => merge(list || [], [message]));
      },
      [chat.code],
    ),
  );

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages]);

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const data = await dispatch(postMeetingChatMessage(chat.code, body));
      setMessages((list) => merge(list || [], [data]));
      setText("");
    } catch (err) {
      toast.error(err.response?.data?.message || t("meetChat.sendFailed"));
    }
    setSending(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={chat.title}
      size="lg"
      footer={
        <form onSubmit={send} className="flex w-full gap-2">
          <input
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            aria-label={t("room.chatPlaceholder")}
            placeholder={t("room.chatPlaceholder")}
            className="h-10 min-w-0 flex-1 rounded-xl bg-elevated px-3 text-sm text-ink outline-none placeholder:text-faint"
          />
          <IconButton type="submit" tone="solid" label={t("room.send")} disabled={!text.trim() || sending}>
            <SendHorizontal size={17} />
          </IconButton>
        </form>
      }
    >
      {["live", "scheduled"].includes(status) && (
        <Button
          size="sm"
          variant="soft"
          className="mb-3"
          startIcon={<Video size={15} />}
          onClick={() => navigate(`/meet/${chat.code}`)}
        >
          {t("meetChat.join")}
        </Button>
      )}
      {!messages ? (
        <div className="grid place-items-center py-10 text-accent">
          <Spinner />
        </div>
      ) : (
        <ul className="space-y-2.5">
          {messages.map((message) => {
            const mine = message.user?._id === currentUserId;
            return (
              <li key={message.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                <span className="mb-0.5 text-[11px] text-muted">
                  {!mine && `${nameOf(message.user)} · `}
                  {new Date(message.timestamp).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                </span>
                <p
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm",
                    mine ? "bg-accent text-on-accent" : "bg-elevated text-ink",
                  )}
                >
                  {message.text}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <div ref={endRef} />
    </Modal>
  );
};
