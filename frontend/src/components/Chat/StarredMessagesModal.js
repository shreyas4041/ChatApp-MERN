import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { Star } from "lucide-react";
import { fetchStarredMessages } from "../../redux/actions/chatActions";
import { Avatar, EmptyState, Modal, Spinner } from "../ui";

const StarredMessagesModal = ({ open, onClose, conversationId, onJump }) => {
  const dispatch = useDispatch();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    dispatch(fetchStarredMessages(conversationId))
      .then((data) => setItems(data || []))
      .finally(() => setLoading(false));
  }, [dispatch, open, conversationId]);

  return (
    <Modal open={open} onClose={onClose} title="Starred messages" size="sm">
      {loading ? (
        <div className="grid place-items-center py-10">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Star} title="No starred messages yet" />
      ) : (
        <div className="max-h-96 space-y-2 overflow-y-auto">
          {items.map((msg) => (
            <button
              key={msg._id}
              type="button"
              onClick={() => {
                onJump?.(msg);
                onClose();
              }}
              className="flex w-full items-start gap-3 rounded-2xl border border-line p-3 text-left transition hover:bg-elevated"
            >
              <Avatar src={msg.sender?.avatar} name={msg.sender?.username} size={32} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-ink">
                    @{msg.sender?.username}
                  </span>
                  <span className="text-[11px] text-muted">
                    {new Date(msg.timestamp || msg.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-ink">
                  {msg.content || msg.fileName || `[${msg.type}]`}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
};

export default StarredMessagesModal;
