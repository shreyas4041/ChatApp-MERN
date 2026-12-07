import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Hash, Lock } from "lucide-react";
import { createChannel } from "../../redux/actions/workspaceActions";
import { fetchFriends } from "../../redux/actions/friendRequestActions";
import { Button, Input, Modal, cn } from "../ui";
import PeoplePicker from "../Chat/PeoplePicker";

const VISIBILITY = [
  { value: "public", icon: Hash, label: "Public", hint: "Anyone here can find and join it" },
  { value: "private", icon: Lock, label: "Private", hint: "Only people who are added" },
];

const CreateChannelModal = ({ open, onClose }) => {
  const dispatch = useDispatch();
  const workspaceId = useSelector((state) => state.workspaces.activeId);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [saving, setSaving] = useState(false);
  const [memberIds, setMemberIds] = useState([]);
  const friends = useSelector((state) => state.users.friends);
  const myId = useSelector((state) => state.auth.user?._id);
  const workspaceMembers = useSelector(
    (state) => state.workspaces.list.find((w) => w._id === state.workspaces.activeId)?.members,
  );

  // Inside a workspace only its members can be added; otherwise your friends.
  const people = useMemo(
    () =>
      workspaceId
        ? (workspaceMembers || []).map((m) => m.user).filter((user) => user._id !== myId)
        : friends || [],
    [workspaceId, workspaceMembers, friends, myId],
  );

  const toggle = (id) =>
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));

  useEffect(() => {
    if (open) {
      setName("");
      setTopic("");
      setVisibility("public");
      setMemberIds([]);
      if (!workspaceId) dispatch(fetchFriends());
    }
  }, [open, workspaceId, dispatch]);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const created = await dispatch(
      createChannel({ name, topic, visibility, memberIds, ...(workspaceId && { workspaceId }) }),
    );
    setSaving(false);
    if (created) onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Create a channel" size="md">
      <form onSubmit={submit} className="space-y-4">
        <Input
          label="Name"
          name="channel-name"
          placeholder="design-reviews"
          maxLength={40}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
        />
        <Input
          label="Topic (optional)"
          name="channel-topic"
          placeholder="What is it for?"
          maxLength={250}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2">
          {VISIBILITY.map(({ value, icon: Icon, label, hint }) => (
            <button
              key={value}
              type="button"
              aria-pressed={visibility === value}
              onClick={() => setVisibility(value)}
              className={cn(
                "rounded-2xl border-2 p-3 text-left",
                visibility === value ? "border-accent bg-accent/10" : "border-line",
              )}
            >
              <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Icon size={15} /> {label}
              </span>
              <span className="mt-1 block text-xs text-muted">{hint}</span>
            </button>
          ))}
        </div>
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink">
            Add people <span className="text-muted">({memberIds.length} selected)</span>
          </p>
          <PeoplePicker
            people={people}
            selected={memberIds}
            onToggle={toggle}
            listClassName="max-h-44 overflow-y-auto"
            empty={
              workspaceId
                ? "Nobody else is in this workspace yet. Invite people from the workspace settings, then add them here."
                : "Add friends in People first. You can also add them to the channel later."
            }
          />
        </div>
        <Button type="submit" fullWidth loading={saving} disabled={!name.trim()}>
          Create channel
        </Button>
      </form>
    </Modal>
  );
};

export default CreateChannelModal;
