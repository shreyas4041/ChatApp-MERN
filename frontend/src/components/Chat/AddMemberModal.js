import React, { useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import { Check, Search } from "lucide-react";
import { addUserToGroup } from "../../redux/actions/chatActions";
import { Alert, Avatar, Button, EmptyState, Input, Modal, cn } from "../ui";

const AddMemberModal = ({ open, onClose, conversation, allFriends }) => {
  const dispatch = useDispatch();
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const memberIds = useMemo(
    () => (conversation?.members || []).map((m) => m._id),
    [conversation?.members],
  );

  useEffect(() => {
    if (!open) {
      setSearchTerm("");
      setSelectedUserIds([]);
      setError("");
    }
  }, [open]);

  const available = useMemo(
    () =>
      (allFriends || []).filter(
        (friend) =>
          !memberIds.includes(friend._id) &&
          friend.username.toLowerCase().includes(searchTerm.toLowerCase()),
      ),
    [allFriends, memberIds, searchTerm],
  );

  const toggle = (userId) =>
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );

  const handleAdd = async () => {
    if (selectedUserIds.length === 0) return;
    setLoading(true);
    setError("");
    try {
      for (const userId of selectedUserIds) {
        await dispatch(addUserToGroup(conversation._id, userId));
      }
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Failed to add members");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Add to “${conversation?.name || "Group"}”`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={loading} disabled={selectedUserIds.length === 0} onClick={handleAdd}>
            Add {selectedUserIds.length > 0 ? `(${selectedUserIds.length})` : ""}
          </Button>
        </>
      }
    >
      {error && <Alert className="mb-4">{error}</Alert>}
      <Input
        placeholder="Search friends"
        aria-label="Search friends"
        startIcon={<Search size={17} />}
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        wrapperClassName="mb-3"
      />
      {available.length === 0 ? (
        <EmptyState title="No friends to add">
          {searchTerm ? "No friends match your search." : "All your friends are already in this group."}
        </EmptyState>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {available.map((friend) => {
            const selected = selectedUserIds.includes(friend._id);
            return (
              <li key={friend._id}>
                <button
                  type="button"
                  onClick={() => toggle(friend._id)}
                  className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-elevated"
                >
                  <Avatar src={friend.avatar} name={friend.username} size={40} />
                  <span className="flex-1 truncate font-medium text-ink">{friend.username}</span>
                  <span
                    className={cn(
                      "grid h-6 w-6 place-items-center rounded-full border-2 transition",
                      selected ? "border-accent bg-accent text-on-accent" : "border-line",
                    )}
                  >
                    {selected && <Check size={14} strokeWidth={3} />}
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

export default AddMemberModal;
