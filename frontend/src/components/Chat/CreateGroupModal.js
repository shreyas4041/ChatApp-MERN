import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { Check } from "lucide-react";
import { createGroupChat } from "../../redux/actions/chatActions";
import { Alert, Avatar, Button, EmptyState, Input, Modal, cn } from "../ui";

const CreateGroupModal = ({ open, onClose, friends }) => {
  const dispatch = useDispatch();
  const [groupName, setGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const reset = () => {
    setGroupName("");
    setSelectedMembers([]);
    setError("");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const toggleMember = (userId) =>
    setSelectedMembers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );

  const handleSubmit = async () => {
    if (!groupName.trim()) return setError("Group name is required.");
    if (selectedMembers.length === 0) return setError("Select at least one member.");
    setError("");
    setLoading(true);
    try {
      // The server adds the creator as admin.
      await dispatch(createGroupChat({ name: groupName.trim(), members: selectedMembers }));
      handleClose();
    } catch (e) {
      setError(e.message || "Failed to create group.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Create new group"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            loading={loading}
            disabled={!groupName.trim() || selectedMembers.length === 0}
            onClick={handleSubmit}
          >
            Create group
          </Button>
        </>
      }
    >
      {error && <Alert className="mb-4">{error}</Alert>}
      <Input
        label="Group name"
        autoFocus
        maxLength={50}
        value={groupName}
        onChange={(e) => setGroupName(e.target.value)}
        wrapperClassName="mb-5"
      />

      <p className="mb-2 text-[13px] font-medium text-ink">
        Add members <span className="text-muted">({selectedMembers.length} selected)</span>
      </p>
      {friends && friends.length > 0 ? (
        <ul className="-mx-2 flex flex-col">
          {friends.map((friend) => {
            const selected = selectedMembers.includes(friend._id);
            return (
              <li key={friend._id}>
                <button
                  type="button"
                  onClick={() => toggleMember(friend._id)}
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
      ) : (
        <EmptyState title="No friends to add">Add friends from People first.</EmptyState>
      )}
    </Modal>
  );
};

export default CreateGroupModal;
