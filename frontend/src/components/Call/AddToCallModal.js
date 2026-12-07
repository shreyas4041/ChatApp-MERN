import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Check, Search, UserPlus } from "lucide-react";
import api from "../../api";
import { Avatar, Button, Input, Modal } from "../ui";

/**
 * Contact picker modal shown during an active 1:1 call to invite 1+ people,
 * upgrading the call into a live Vynora group call.
 */
const AddToCallModal = ({ open, onClose, peerId, onConfirm }) => {
  const currentUser = useSelector((state) => state.auth.user);
  const cachedFriends = useSelector((state) => state.users?.friends || []);
  const [contacts, setContacts] = useState([]);
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelectedIds([]);
      setQuery("");
      return;
    }
    let cancelled = false;
    if (cachedFriends.length > 0) {
      setContacts(cachedFriends);
    } else {
      api
        .get("/friends")
        .then((res) => {
          if (!cancelled && Array.isArray(res.data)) setContacts(res.data);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [open, cachedFriends]);

  useEffect(() => {
    if (!open) return undefined;
    const trimmed = query.trim();
    if (!trimmed) {
      setContacts(cachedFriends);
      return undefined;
    }
    const timer = setTimeout(() => {
      api
        .get(`/users/search?query=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          if (Array.isArray(res.data)) setContacts(res.data);
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [open, query, cachedFriends]);

  const candidates = contacts.filter(
    (u) => u?._id && u._id !== currentUser?._id && u._id !== peerId,
  );

  const toggle = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleConfirm = async () => {
    if (selectedIds.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(selectedIds);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add people to call" size="sm">
      <div className="space-y-4">
        <p className="text-xs text-muted">
          Adding people upgrades this 1:1 call into a multi-party room seamlessly.
        </p>

        <Input
          placeholder="Search users…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          startIcon={<Search size={16} />}
        />

        <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
          {candidates.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No matching contacts found.</p>
          ) : (
            candidates.map((u) => {
              const checked = selectedIds.includes(u._id);
              return (
                <button
                  key={u._id}
                  type="button"
                  onClick={() => toggle(u._id)}
                  className="flex w-full items-center gap-3 rounded-lg border border-line bg-elevated px-3 py-2 text-left transition hover:border-accent/50"
                >
                  <Avatar src={u.avatar} name={u.username} size={36} online={u.isOnline} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{u.username}</p>
                    <p className="truncate text-xs text-muted">
                      {[u.firstName, u.lastName].filter(Boolean).join(" ") || u.email}
                    </p>
                  </div>
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${
                      checked
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line bg-surface"
                    }`}
                  >
                    {checked && <Check size={13} />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={submitting}
            disabled={selectedIds.length === 0}
            startIcon={<UserPlus size={15} />}
            onClick={handleConfirm}
          >
            Add ({selectedIds.length})
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default AddToCallModal;
