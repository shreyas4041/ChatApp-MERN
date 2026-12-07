import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Check, Search, Users } from "lucide-react";
import { Avatar, Button, EmptyState, Input, Modal, cn } from "../ui";
import { otherMemberOf, titleOf } from "../../utils/chat";

export const MAX_FORWARD = 25; // messages x chats, to stay under the send limit

// Pick one or more chats to forward to. `onSelect` receives the chosen list.
const ForwardMessageModal = ({ open, onClose, onSelect, messageCount = 1 }) => {
  const conversations = useSelector((state) => state.chat.conversations);
  const currentUserId = useSelector((state) => state.auth.user?._id);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState([]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return conversations.filter(
      (c) => !c.archivedAt && titleOf(c, currentUserId).toLowerCase().includes(term),
    );
  }, [conversations, currentUserId, search]);

  const maxChats = Math.max(1, Math.floor(MAX_FORWARD / messageCount));
  const toggle = (id) =>
    setPicked((list) =>
      list.includes(id) ? list.filter((x) => x !== id) : list.length < maxChats ? [...list, id] : list,
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Forward to…"
      size="sm"
      footer={
        <>
          <span className="mr-auto self-center text-xs text-muted">
            {picked.length} of {maxChats} chats
          </span>
          <Button
            disabled={!picked.length}
            onClick={() => onSelect(conversations.filter((c) => picked.includes(c._id)))}
          >
            Forward
          </Button>
        </>
      }
    >
      <Input
        placeholder="Search chats"
        startIcon={<Search size={17} />}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        wrapperClassName="mb-3"
        aria-label="Search chats"
      />
      {filtered.length === 0 ? (
        <EmptyState title="No chats found" />
      ) : (
        <ul className="-mx-2 flex flex-col">
          {filtered.map((conversation) => {
            const other = otherMemberOf(conversation, currentUserId);
            const selected = picked.includes(conversation._id);
            return (
              <li key={conversation._id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggle(conversation._id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition hover:bg-elevated",
                    selected && "bg-accent/10",
                  )}
                >
                  {conversation.isGroupChat ? (
                    <Avatar src={conversation.groupAvatar} name={conversation.name} size={40} icon={<Users size={18} />} />
                  ) : (
                    <Avatar src={other?.avatar} name={other?.username} size={40} />
                  )}
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">
                    {titleOf(conversation, currentUserId)}
                  </span>
                  <span
                    className={cn(
                      "grid h-5 w-5 place-items-center rounded-full border",
                      selected ? "border-accent bg-accent text-on-accent" : "border-line",
                    )}
                  >
                    {selected && <Check size={13} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
};

export default ForwardMessageModal;
