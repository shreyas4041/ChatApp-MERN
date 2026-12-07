import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Hash, Lock, Search } from "lucide-react";
import { browseChannels, joinChannel } from "../../redux/actions/workspaceActions";
import { setActiveConversation } from "../../redux/actions/chatActions";
import { Button, Input, Modal } from "../ui";

const BrowseChannelsModal = ({ open, onClose, onCreate }) => {
  const dispatch = useDispatch();
  const { activeId, browse } = useSelector((state) => state.workspaces);
  const conversations = useSelector((state) => state.chat.conversations);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (open) setQ("");
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => dispatch(browseChannels(activeId, q.trim())), 200);
    return () => clearTimeout(timer);
  }, [open, q, activeId, dispatch]);

  const openChannel = async (channel) => {
    const known = conversations.find((c) => c._id === channel._id);
    if (channel.isMember && known) dispatch(setActiveConversation(known));
    else if (!(await dispatch(joinChannel(channel._id)))) return;
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Browse channels">
      <Input
        aria-label="Search channels"
        placeholder="Search channels"
        startIcon={<Search size={17} />}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
      />
      <ul className="mt-3 space-y-1">
        {browse.map((channel) => (
          <li key={channel._id} className="flex items-center gap-3 rounded-2xl p-2.5 hover:bg-elevated">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-elevated text-muted">
              {channel.visibility === "private" ? <Lock size={16} /> : <Hash size={17} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{channel.name}</p>
              <p className="truncate text-xs text-muted">
                {channel.memberCount} members
                {(channel.topic || channel.description) && ` · ${channel.topic || channel.description}`}
              </p>
            </div>
            <Button size="sm" variant={channel.isMember ? "ghost" : "soft"} onClick={() => openChannel(channel)}>
              {channel.isMember ? "Open" : "Join"}
            </Button>
          </li>
        ))}
        {!browse.length && <li className="py-8 text-center text-sm text-muted">No channels found.</li>}
      </ul>
      <Button fullWidth variant="outline" className="mt-3" onClick={onCreate}>
        Create a new channel
      </Button>
    </Modal>
  );
};

export default BrowseChannelsModal;
