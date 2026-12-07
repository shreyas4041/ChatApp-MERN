import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Check, ChevronDown, Home, KeyRound, Plus, Settings } from "lucide-react";
import { createWorkspace, joinWorkspace, selectWorkspace } from "../../redux/actions/workspaceActions";
import { fetchConversations } from "../../redux/actions/chatActions";
import { Button, Input, Menu, MenuDivider, MenuItem, Modal } from "../ui";
import WorkspaceSettingsModal from "./WorkspaceSettingsModal";

const FORMS = {
  create: { title: "Create a workspace", label: "Workspace name", button: "Create", action: createWorkspace },
  join: { title: "Join a workspace", label: "Invite code", button: "Join", action: joinWorkspace },
};

const NameModal = ({ kind, onClose }) => {
  const dispatch = useDispatch();
  const [value, setValue] = useState("");
  const form = FORMS[kind];

  useEffect(() => setValue(""), [kind]);
  if (!form) return null;

  const submit = async (e) => {
    e.preventDefault();
    const workspace = await dispatch(form.action(value.trim()));
    if (!workspace) return;
    dispatch(selectWorkspace(workspace._id));
    dispatch(fetchConversations());
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={form.title} size="sm" mobileFull={false}>
      <form onSubmit={submit} className="space-y-4">
        <Input label={form.label} name="workspace-value" autoFocus maxLength={50} value={value} onChange={(e) => setValue(e.target.value)} />
        <Button type="submit" fullWidth disabled={!value.trim()}>
          {form.button}
        </Button>
      </form>
    </Modal>
  );
};

const WorkspaceSwitcher = () => {
  const dispatch = useDispatch();
  const { list, activeId } = useSelector((state) => state.workspaces);
  const active = list.find((w) => w._id === activeId);
  const { conversations, unreadCounts } = useSelector((state) => state.chat);
  // Unread channel messages per workspace ("" = Home), so none stay hidden.
  const unread = {};
  conversations.forEach((c) => {
    if (c.isChannel && unreadCounts[c._id] > 0) {
      unread[c.workspace || ""] = (unread[c.workspace || ""] || 0) + unreadCounts[c._id];
    }
  });
  const unreadElsewhere = Object.keys(unread).some((id) => id !== (activeId || ""));
  const [anchor, setAnchor] = useState(null);
  const [form, setForm] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-label="Switch workspace"
        className="flex min-w-0 items-center gap-1.5 rounded-xl px-1.5 py-1 text-lg font-semibold tracking-tight text-ink hover:bg-elevated"
      >
        <span className="truncate">{active?.name || "Home"}</span>
        <ChevronDown size={17} className="shrink-0 text-muted" />
        {unreadElsewhere && (
          <span aria-label="Unread in another workspace" className="h-2.5 w-2.5 shrink-0 rounded-full bg-orange" />
        )}
      </button>
      <Menu open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} placement="bottom-start">
        <MenuItem icon={<Home size={17} />} selected={!activeId} onClick={() => dispatch(selectWorkspace(null))}>
          Home{unread[""] ? ` (${unread[""]} new)` : ""}
        </MenuItem>
        {list.map((w) => (
          <MenuItem
            key={w._id}
            icon={w._id === activeId ? <Check size={17} /> : <span className="text-xs font-bold">{w.name[0]?.toUpperCase()}</span>}
            selected={w._id === activeId}
            onClick={() => dispatch(selectWorkspace(w._id))}
          >
            {w.name}
            {unread[w._id] ? ` (${unread[w._id]} new)` : ""}
          </MenuItem>
        ))}
        <MenuDivider />
        <MenuItem icon={<Plus size={17} />} onClick={() => setForm("create")}>
          Create workspace
        </MenuItem>
        <MenuItem icon={<KeyRound size={17} />} onClick={() => setForm("join")}>
          Join with a code
        </MenuItem>
        {active && (
          <MenuItem icon={<Settings size={17} />} onClick={() => setSettingsOpen(true)}>
            Workspace settings
          </MenuItem>
        )}
      </Menu>
      <NameModal kind={form} onClose={() => setForm(null)} />
      <WorkspaceSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} workspaceId={activeId} />
    </>
  );
};

export default WorkspaceSwitcher;
