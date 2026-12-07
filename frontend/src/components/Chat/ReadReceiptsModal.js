import React from "react";
import { CheckCheck } from "lucide-react";
import { Avatar, Modal } from "../ui";

const ReadReceiptsModal = ({ open, onClose, message, members = [] }) => {
  if (!message) return null;
  const senderId = message.sender?._id || message.sender;
  const receiptMap = new Map();

  (message.readReceipts || []).forEach((r) => {
    const id = r.user?._id || r.user;
    if (id) receiptMap.set(String(id), r.readAt);
  });
  (message.readBy || []).forEach((u) => {
    const id = u?._id || u;
    if (id && !receiptMap.has(String(id))) receiptMap.set(String(id), null);
  });

  const others = members.filter((m) => String(m._id) !== String(senderId));
  const readMembers = others.filter((m) => receiptMap.has(String(m._id)));
  const unreadMembers = others.filter((m) => !receiptMap.has(String(m._id)));
  const sentAt = message.timestamp || message.createdAt;

  return (
    <Modal open={open} onClose={onClose} title="Message info" size="sm">
      <div className="space-y-4">
        {sentAt && (
          <div className="flex items-center justify-between rounded-xl bg-elevated px-3 py-2 text-xs">
            <span className="font-semibold text-muted">Sent</span>
            <span className="font-medium text-ink">
              {new Date(sentAt).toLocaleString([], {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>
        )}
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
            <CheckCheck size={14} /> Read by ({readMembers.length})
          </p>
          {readMembers.length === 0 ? (
            <p className="text-xs text-muted">No one has read this message yet.</p>
          ) : (
            <div className="space-y-2">
              {readMembers.map((m) => {
                const readAt = receiptMap.get(String(m._id));
                return (
                  <div key={m._id} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Avatar src={m.avatar} name={m.username} size={32} />
                      <span className="text-sm font-medium text-ink">@{m.username}</span>
                    </div>
                    <span className="text-xs text-muted">
                      {readAt
                        ? new Date(readAt).toLocaleString([], {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Read"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {unreadMembers.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
              Delivered to ({unreadMembers.length})
            </p>
            <div className="space-y-2">
              {unreadMembers.map((m) => (
                <div key={m._id} className="flex items-center gap-2.5 opacity-75">
                  <Avatar src={m.avatar} name={m.username} size={30} />
                  <span className="text-sm text-ink">@{m.username}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default ReadReceiptsModal;
