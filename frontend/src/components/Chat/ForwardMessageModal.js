import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Search, Users } from "lucide-react";
import { Avatar, EmptyState, Input, Modal } from "../ui";

const titleOf = (conversation, currentUserId) =>
  conversation.isGroupChat
    ? conversation.name || "Group"
    : conversation.members?.find((m) => m._id !== currentUserId)?.username || "Unknown user";

// Lets the user pick which conversation a message is forwarded to.
const ForwardMessageModal = ({ open, onClose, onSelect }) => {
  const conversations = useSelector((state) => state.chat.conversations);
  const currentUserId = useSelector((state) => state.auth.user?._id);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return conversations.filter((c) => titleOf(c, currentUserId).toLowerCase().includes(term));
  }, [conversations, currentUserId, search]);

  return (
    <Modal open={open} onClose={onClose} title="Forward to…" size="sm">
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
            const other = conversation.members?.find((m) => m._id !== currentUserId);
            return (
              <li key={conversation._id}>
                <button
                  onClick={() => onSelect(conversation)}
                  className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition hover:bg-elevated"
                >
                  {conversation.isGroupChat ? (
                    <Avatar src={conversation.groupAvatar} name={conversation.name} size={40} icon={<Users size={18} />} />
                  ) : (
                    <Avatar src={other?.avatar} name={other?.username} size={40} />
                  )}
                  <span className="truncate font-medium text-ink">{titleOf(conversation, currentUserId)}</span>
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
