import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Hash, Search, Users } from "lucide-react";
import {
  accessOrCreateConversation,
  fetchConversations,
  markConversationAsRead,
  setActiveConversation,
} from "../../redux/actions/chatActions";
import { browseChannels, joinChannel } from "../../redux/actions/workspaceActions";
import { joinConversationSocket } from "../../services/socketService";
import { otherMemberOf, titleOf } from "../../utils/chat";
import { nextConversationId } from "../../utils/navigation";
import { Avatar, Input, Modal, cn } from "../ui";

const SHORTCUTS = [
  ["Ctrl / ⌘ + K", "Jump to a chat, channel or person"],
  ["Alt + ↑ / ↓", "Previous or next chat"],
  ["Alt + Shift + ↑ / ↓", "Previous or next unread chat"],
  ["Ctrl / ⌘ + B or I", "Bold or italic in the message box"],
  ["Enter / Shift + Enter", "Send, or start a new line"],
  ["Ctrl / ⌘ + /", "Show these shortcuts"],
];

// Global keyboard shortcuts, and the Ctrl+K switcher.
const QuickSwitcher = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { conversations, activeConversation, unreadCounts, listFilter } = useSelector((state) => state.chat);
  const friends = useSelector((state) => state.users.friends);
  const { browse, activeId } = useSelector((state) => state.workspaces);
  const me = useSelector((state) => state.auth.user?._id);

  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);

  const openConversation = (conversation) => {
    navigate("/chat");
    if (activeConversation?._id !== conversation._id) {
      dispatch(setActiveConversation(conversation));
      joinConversationSocket(conversation._id);
    }
    if (unreadCounts[conversation._id] > 0) dispatch(markConversationAsRead(conversation._id));
  };

  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (mod && e.key === "/") {
        e.preventDefault();
        setHelp((v) => !v);
      } else if (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        const id = nextConversationId(
          conversations,
          activeConversation?._id,
          e.key === "ArrowDown" ? 1 : -1,
          e.shiftKey ? unreadCounts : null,
        );
        const next = conversations.find((c) => c._id === id);
        if (next) openConversation(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setCursor(0);
    // Search every chat, not only the folder that is showing.
    if (!conversations.length || listFilter.category || listFilter.archived) dispatch(fetchConversations());
    dispatch(browseChannels(activeId));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const results = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^[#@]/, "");
    const matches = (text) => !q || text?.toLowerCase().includes(q);
    const chats = conversations
      .filter((c) => matches(titleOf(c, me)))
      .map((c) => ({ key: c._id, label: titleOf(c, me), conversation: c }));
    const chattingWith = new Set(
      conversations.filter((c) => !c.isGroupChat).map((c) => otherMemberOf(c, me)?._id),
    );
    const people = friends
      .filter((f) => !chattingWith.has(f._id) && matches(f.username))
      .map((f) => ({ key: f._id, label: f.username, hint: "Start a chat", person: f }));
    const channels = browse
      .filter((c) => !c.isMember && matches(c.name))
      .map((c) => ({ key: c._id, label: `#${c.name}`, hint: "Join channel", channel: c }));
    return [...chats, ...people, ...channels].slice(0, 12);
  }, [query, conversations, friends, browse, me]);

  const choose = (item) => {
    if (!item) return;
    setOpen(false);
    if (item.conversation) {
      openConversation(item.conversation);
      return;
    }
    navigate("/chat");
    if (item.person) dispatch(accessOrCreateConversation(item.person._id));
    else dispatch(joinChannel(item.channel._id));
  };

  return (
    <>
      <Modal open={open} onClose={() => setOpen(false)} title="Jump to…" size="sm" mobileFull={false}>
        <Input
          autoFocus
          aria-label="Search chats, channels and people"
          placeholder="Chat, #channel or person"
          startIcon={<Search size={17} />}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              setCursor((c) => (c + step + results.length) % (results.length || 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              choose(results[cursor]);
            }
          }}
        />
        <ul className="mt-3" role="listbox" aria-label="Results">
          {results.map((item, i) => {
            const c = item.conversation;
            const isChannel = Boolean(item.channel || c?.isChannel);
            return (
              <li key={item.key} role="option" aria-selected={i === cursor}>
                <button
                  type="button"
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => choose(item)}
                  className={cn("flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left", i === cursor && "bg-elevated")}
                >
                  {isChannel ? (
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-elevated text-muted ring-1 ring-line">
                      <Hash size={16} />
                    </span>
                  ) : (
                    <Avatar
                      src={item.person?.avatar || (c?.isGroupChat ? c.groupAvatar : otherMemberOf(c, me)?.avatar)}
                      name={item.label}
                      size={32}
                      icon={c?.isGroupChat ? <Users size={16} /> : undefined}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{item.label}</span>
                  {item.hint && <span className="text-xs text-muted">{item.hint}</span>}
                </button>
              </li>
            );
          })}
          {!results.length && <li className="py-6 text-center text-sm text-muted">Nothing found.</li>}
        </ul>
      </Modal>

      <Modal open={help} onClose={() => setHelp(false)} title="Keyboard shortcuts" size="sm" mobileFull={false}>
        <dl className="space-y-2.5">
          {SHORTCUTS.map(([keys, label]) => (
            <div key={keys} className="flex items-center justify-between gap-3 text-sm">
              <dt className="text-ink">{label}</dt>
              <dd>
                <kbd className="whitespace-nowrap rounded-lg bg-elevated px-2 py-1 font-mono text-xs text-muted">{keys}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Modal>
    </>
  );
};

export default QuickSwitcher;
