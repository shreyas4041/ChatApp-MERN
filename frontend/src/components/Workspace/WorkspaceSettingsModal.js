import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Copy, ImagePlus, Trash2, UserMinus } from "lucide-react";
import {
  addEmoji,
  addWorkspaceMember,
  createWorkspaceInvite,
  deleteWorkspace,
  fetchWorkspace,
  removeEmoji,
  removeUserGroup,
  removeWorkspaceMember,
  renameWorkspace,
  revokeWorkspaceInvite,
  saveUserGroup,
  setWorkspaceRole,
} from "../../redux/actions/workspaceActions";
import { fetchConversations } from "../../redux/actions/chatActions";
import { CustomEmoji } from "../../utils/richText";
import { Avatar, Button, ConfirmDialog, IconButton, Input, Modal, Select, Tabs } from "../ui";

const Members = ({ workspace, me, canManage, confirm }) => {
  const dispatch = useDispatch();
  const friends = useSelector((state) => state.users.friends);
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("member");
  const members = workspace.members || [];
  const memberIds = new Set(members.map((m) => m.user._id));
  const candidates = friends.filter((f) => !memberIds.has(f._id));
  const isOwner = workspace.myRole === "owner";

  const add = async () => {
    if (await dispatch(addWorkspaceMember(workspace._id, userId, role))) setUserId("");
  };

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex flex-wrap items-end gap-2">
          <Select aria-label="Friend to add" wrapperClassName="min-w-[150px] flex-1" value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">Choose a friend…</option>
            {candidates.map((f) => (
              <option key={f._id} value={f._id}>
                {f.username}
              </option>
            ))}
          </Select>
          <Select aria-label="Role for new member" value={role} onChange={(e) => setRole(e.target.value)}>
            {isOwner && <option value="admin">Admin</option>}
            <option value="member">Member</option>
            <option value="guest">Guest</option>
          </Select>
          <Button onClick={add} disabled={!userId}>
            Add
          </Button>
        </div>
      )}
      <ul className="space-y-1">
        {members.map(({ user, role: theirRole }) => {
          const mine = user._id === me;
          // Only the owner may change or remove an admin.
          const editable = canManage && !mine && theirRole !== "owner" && (isOwner || theirRole !== "admin");
          return (
            <li key={user._id} className="flex items-center gap-3 rounded-2xl py-1.5">
              <Avatar src={user.avatar} name={user.username} size={36} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                {user.username}
                {mine && <span className="font-normal text-muted"> (you)</span>}
              </span>
              {editable ? (
                <>
                  <Select
                    aria-label={`Role of ${user.username}`}
                    value={theirRole}
                    onChange={(e) => dispatch(setWorkspaceRole(workspace._id, user._id, e.target.value))}
                  >
                    {isOwner && <option value="owner">Make owner</option>}
                    {(isOwner || theirRole === "admin") && <option value="admin">Admin</option>}
                    <option value="member">Member</option>
                    <option value="guest">Guest</option>
                  </Select>
                  <IconButton
                    size="sm"
                    label={`Remove ${user.username}`}
                    onClick={() =>
                      confirm({
                        title: `Remove ${user.username}?`,
                        message: "They lose access to this workspace and its channels.",
                        label: "Remove",
                        run: () => dispatch(removeWorkspaceMember(workspace._id, user._id)),
                      })
                    }
                  >
                    <UserMinus size={16} />
                  </IconButton>
                </>
              ) : (
                <span className="text-xs capitalize text-muted">{theirRole}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const Invite = ({ workspace }) => {
  const dispatch = useDispatch();
  const copy = () =>
    navigator.clipboard
      ?.writeText(workspace.inviteCode)
      .then(() => toast.success("Invite code copied"))
      .catch(() => toast.info("Select the code and copy it."));

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Anyone with this code can join as a member, using “Join with a code” in the workspace menu.
      </p>
      {workspace.inviteCode ? (
        <div className="flex items-center gap-2">
          <code className="flex-1 select-all rounded-2xl bg-elevated px-4 py-3 text-sm text-ink">{workspace.inviteCode}</code>
          <IconButton label="Copy invite code" onClick={copy}>
            <Copy size={18} />
          </IconButton>
        </div>
      ) : (
        <p className="text-sm text-ink">No active invite code.</p>
      )}
      <div className="flex gap-2">
        <Button variant="soft" onClick={() => dispatch(createWorkspaceInvite(workspace._id))}>
          {workspace.inviteCode ? "New code" : "Create code"}
        </Button>
        {workspace.inviteCode && (
          <Button variant="ghost" onClick={() => dispatch(revokeWorkspaceInvite(workspace._id))}>
            Turn off
          </Button>
        )}
      </div>
    </div>
  );
};

const Groups = ({ workspace, canManage }) => {
  const dispatch = useDispatch();
  const [handle, setHandle] = useState("");
  const [picked, setPicked] = useState([]);
  const members = workspace.members || [];
  const nameOf = (id) => members.find((m) => m.user._id === id)?.user.username;

  const save = async () => {
    if (await dispatch(saveUserGroup(workspace._id, handle, { memberIds: picked }))) {
      setHandle("");
      setPicked([]);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">A group like @developers notifies all its people at once.</p>
      <ul className="space-y-2">
        {(workspace.userGroups || []).map((group) => (
          <li key={group.handle} className="flex items-center gap-2 rounded-2xl bg-elevated px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">@{group.handle}</p>
              <p className="truncate text-xs text-muted">{group.members.map(nameOf).filter(Boolean).join(", ") || "No people"}</p>
            </div>
            {canManage && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setHandle(group.handle);
                    setPicked(group.members);
                  }}
                >
                  Edit
                </Button>
                <IconButton size="sm" label={`Delete @${group.handle}`} onClick={() => dispatch(removeUserGroup(workspace._id, group.handle))}>
                  <Trash2 size={16} />
                </IconButton>
              </>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <div className="space-y-2 border-t border-line pt-3">
          <Input
            label="Group handle"
            name="group-handle"
            placeholder="developers"
            maxLength={30}
            value={handle}
            onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ""))}
          />
          <div className="max-h-40 overflow-y-auto">
            {members.map(({ user }) => (
              <label key={user._id} className="flex items-center gap-2 py-1 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={picked.includes(user._id)}
                  onChange={() =>
                    setPicked((list) => (list.includes(user._id) ? list.filter((id) => id !== user._id) : [...list, user._id]))
                  }
                />
                {user.username}
              </label>
            ))}
          </div>
          <Button onClick={save} disabled={handle.length < 2 || !picked.length}>
            Save group
          </Button>
        </div>
      )}
    </div>
  );
};

const Emoji = ({ workspace, me, canManage }) => {
  const dispatch = useDispatch();
  const [name, setName] = useState("");
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const done = await dispatch(addEmoji(workspace._id, name, file));
    setSaving(false);
    if (done) {
      setName("");
      setFile(null);
    }
  };

  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 gap-2">
        {(workspace.emojis || []).map((emoji) => (
          <li key={emoji.name} className="flex items-center gap-2 rounded-2xl bg-elevated px-3 py-2">
            <CustomEmoji emoji={emoji} />
            <span className="min-w-0 flex-1 truncate text-sm text-ink">:{emoji.name}:</span>
            {(canManage || emoji.createdBy === me) && (
              <IconButton size="sm" label={`Delete :${emoji.name}:`} onClick={() => dispatch(removeEmoji(workspace._id, emoji.name))}>
                <Trash2 size={15} />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      {!workspace.emojis?.length && <p className="text-sm text-muted">No custom emoji yet.</p>}
      {workspace.myRole !== "guest" && (
        <div className="space-y-2 border-t border-line pt-3">
          <Input
            label="Emoji name"
            name="emoji-name"
            placeholder="party_parrot"
            maxLength={32}
            value={name}
            onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_+-]/g, ""))}
          />
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-accent">
            <ImagePlus size={18} />
            <span className="truncate">{file ? file.name : "Choose an image"}</span>
            <input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          <Button onClick={save} loading={saving} disabled={name.length < 2 || !file}>
            Add emoji
          </Button>
        </div>
      )}
    </div>
  );
};

const WorkspaceSettingsModal = ({ open, onClose, workspaceId }) => {
  const dispatch = useDispatch();
  const workspace = useSelector((state) => state.workspaces.list.find((w) => w._id === workspaceId));
  const me = useSelector((state) => state.auth.user?._id);
  const [tab, setTab] = useState("members");
  const [name, setName] = useState("");
  const [pending, setPending] = useState(null);

  useEffect(() => {
    if (open && workspaceId) {
      setTab("members");
      dispatch(fetchWorkspace(workspaceId));
    }
  }, [open, workspaceId, dispatch]);

  useEffect(() => {
    setName(workspace?.name || "");
  }, [workspace?.name]);

  if (!open || !workspace) return null;
  const canManage = ["owner", "admin"].includes(workspace.myRole);
  const isOwner = workspace.myRole === "owner";

  const leaveOrDelete = () =>
    setPending(
      isOwner
        ? {
            title: `Delete ${workspace.name}?`,
            message: "All its channels and messages are removed for everyone. This cannot be undone.",
            label: "Delete workspace",
            run: async () => {
              if (await dispatch(deleteWorkspace(workspace._id))) {
                dispatch(fetchConversations());
                onClose();
              }
            },
          }
        : {
            title: `Leave ${workspace.name}?`,
            message: "You will leave its channels too.",
            label: "Leave",
            run: async () => {
              if (await dispatch(removeWorkspaceMember(workspace._id, me))) {
                dispatch(fetchConversations());
                onClose();
              }
            },
          },
    );

  return (
    <>
      <Modal open onClose={onClose} title={`${workspace.name} settings`}>
        {canManage && (
          <div className="mb-4 flex items-end gap-2">
            <Input label="Workspace name" name="workspace-name" wrapperClassName="flex-1" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
            <Button
              variant="soft"
              disabled={!name.trim() || name.trim() === workspace.name}
              onClick={() => dispatch(renameWorkspace(workspace._id, name.trim()))}
            >
              Rename
            </Button>
          </div>
        )}
        <Tabs
          fullWidth
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "members", label: "People" },
            ...(canManage ? [{ value: "invite", label: "Invite" }] : []),
            { value: "groups", label: "Groups" },
            { value: "emoji", label: "Emoji" },
          ]}
        />
        <div className="mt-4">
          {tab === "members" && <Members workspace={workspace} me={me} canManage={canManage} confirm={setPending} />}
          {tab === "invite" && <Invite workspace={workspace} />}
          {tab === "groups" && <Groups workspace={workspace} canManage={canManage} />}
          {tab === "emoji" && <Emoji workspace={workspace} me={me} canManage={canManage} />}
        </div>
        <Button variant="danger-soft" fullWidth className="mt-6" onClick={leaveOrDelete}>
          {isOwner ? "Delete workspace" : "Leave workspace"}
        </Button>
      </Modal>
      <ConfirmDialog confirm={pending} onClose={() => setPending(null)} />
    </>
  );
};

export default WorkspaceSettingsModal;
