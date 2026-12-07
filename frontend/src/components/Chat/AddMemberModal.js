import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import { addUserToGroup } from "../../redux/actions/chatActions";
import { fetchFriends } from "../../redux/actions/friendRequestActions";
import { Alert, Button, Modal } from "../ui";
import PeoplePicker from "./PeoplePicker";

const AddMemberModal = ({ open, onClose, conversation }) => {
  const dispatch = useDispatch();
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const friends = useSelector((state) => state.users.friends);

  // A workspace channel can only take people from that workspace.
  const workspaceMembers = useSelector(
    (state) => state.workspaces.list.find((w) => w._id === conversation?.workspace)?.members,
  );

  useEffect(() => {
    if (open) {
      if (!conversation?.workspace) dispatch(fetchFriends());
    } else {
      setSelectedUserIds([]);
      setError("");
    }
  }, [open, conversation?.workspace, dispatch]);

  const available = useMemo(() => {
    const memberIds = (conversation?.members || []).map((m) => m._id);
    const candidates = conversation?.workspace ? (workspaceMembers || []).map((m) => m.user) : friends || [];
    return candidates.filter((person) => !memberIds.includes(person._id));
  }, [friends, workspaceMembers, conversation?.members, conversation?.workspace]);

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
      const added = selectedUserIds.length;
      toast.success(added === 1 ? "1 person added." : `${added} people added.`);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Failed to add members");
    } finally {
      setLoading(false);
    }
  };

  const prefix = conversation?.isChannel ? "#" : "";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Add people to ${prefix}${conversation?.name || "group"}`}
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
      <PeoplePicker
        people={available}
        selected={selectedUserIds}
        onToggle={toggle}
        empty={
          conversation?.workspace
            ? "Everyone in this workspace is already here. To add someone else, invite them to the workspace first (workspace settings)."
            : "All your friends are already here. Add more friends in People."
        }
      />
    </Modal>
  );
};

export default AddMemberModal;
