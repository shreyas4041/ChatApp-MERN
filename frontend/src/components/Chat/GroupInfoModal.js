import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  Archive,
  ArchiveRestore,
  Camera,
  Check,
  Copy,
  Link2,
  LogOut,
  Pencil,
  RefreshCw,
  Shield,
  ShieldOff,
  Trash2,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import {
  deleteConversation,
  generateGroupInviteLink,
  removeUserFromGroup,
  renameGroupAction,
  revokeGroupInviteLink,
  updateGroupAdmins,
  updateGroupPhoto,
  updateGroupSettings,
} from "../../redux/actions/chatActions";
import { archiveChannel, fetchWorkspace, updateChannel } from "../../redux/actions/workspaceActions";
import GroupDetails from "./GroupDetails";
import WebhooksSection from "../Workspace/WebhooksSection";
import { fetchFriends } from "../../redux/actions/friendRequestActions";
import { Alert, Avatar, Button, Chip, IconButton, Input, Modal } from "../ui";
import AddMemberModal from "./AddMemberModal";

const GroupInfoModal = ({ open, onClose, conversation, currentUser }) => {
  const dispatch = useDispatch();

  const [isEditingName, setIsEditingName] = useState(false);
  const [newGroupName, setNewGroupName] = useState(conversation.name);
  const [isAddMemberOpen, setAddMemberOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");

  const adminSet = new Set([
    ...(conversation.adminIds || []),
    ...(conversation.admin ? [conversation.admin?._id || conversation.admin] : []),
  ]);
  const isAdmin = adminSet.has(currentUser._id);
  const isChannel = Boolean(conversation.isChannel);
  const workspace = useSelector((state) =>
    state.workspaces.list.find((w) => w._id === conversation.workspace),
  );
  // Workspace owners and admins may also manage the channels they are in.
  const canManageChannel = isChannel && (isAdmin || ["owner", "admin"].includes(workspace?.myRole));
  const noun = isChannel ? "channel" : "group";

  useEffect(() => {
    if (open) {
      setNewGroupName(conversation.name);
      setIsEditingName(false);
      setError("");
      dispatch(fetchFriends());
      if (conversation.workspace) dispatch(fetchWorkspace(conversation.workspace));
    }
  }, [open, conversation.name, conversation.workspace, dispatch]);

  const run = async (key, action) => {
    setBusy(key);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  const saveName = () => {
    const name = newGroupName.trim();
    if (!name || name === conversation.name) {
      setIsEditingName(false);
      setNewGroupName(conversation.name);
      return;
    }
    run("rename", async () => {
      if (isChannel) await dispatch(updateChannel(conversation._id, { name }));
      else await dispatch(renameGroupAction(conversation._id, name));
      setIsEditingName(false);
    });
  };

  const removeMember = (memberId) => {
    if (window.confirm(`Remove this member from the ${noun}?`)) {
      run(`remove_${memberId}`, () => dispatch(removeUserFromGroup(conversation._id, memberId)));
    }
  };

  const leave = () => {
    if (window.confirm(`Leave this ${noun}?`)) {
      run("leave", async () => {
        await dispatch(removeUserFromGroup(conversation._id, currentUser._id));
        onClose();
      });
    }
  };

  const deleteGroup = () => {
    if (window.confirm(`Delete “${conversation.name}” for everyone? This cannot be undone.`)) {
      run("delete", async () => {
        await dispatch(deleteConversation(conversation._id));
        onClose();
      });
    }
  };

  const inviteUrl = conversation.inviteCode
    ? `${window.location.origin}/join/${conversation.inviteCode}`
    : "";

  const copyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast.success("Invite link copied!");
    } catch {
      toast.info(inviteUrl);
    }
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title={isChannel ? "Channel settings" : "Group info"} size="sm">
        {error && <Alert className="mb-4">{error}</Alert>}

        <div className="mb-6 flex flex-col items-center text-center">
          <div className="relative">
            <Avatar src={conversation.groupAvatar} name={conversation.name} size={84} />
            {isAdmin && (
              <label className="absolute -bottom-1 -right-1 grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-accent text-on-accent ring-2 ring-surface">
                <Camera size={15} />
                <input
                  type="file"
                  accept="image/*"
                  aria-label={`Change ${noun} photo`}
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) run("photo", () => dispatch(updateGroupPhoto(conversation._id, file)));
                  }}
                />
              </label>
            )}
          </div>
          <div className="mt-3 flex w-full items-center justify-center gap-1">
            {isEditingName && (isAdmin || canManageChannel) ? (
              <>
                <Input
                  autoFocus
                  maxLength={50}
                  aria-label={`${isChannel ? "Channel" : "Group"} name`}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveName()}
                  wrapperClassName="w-56"
                />
                <IconButton tone="accent" label="Save name" onClick={saveName} disabled={busy === "rename"}>
                  <Check size={18} />
                </IconButton>
                <IconButton label="Cancel" onClick={() => setIsEditingName(false)}>
                  <X size={18} />
                </IconButton>
              </>
            ) : (
              <>
                <h3 className="truncate text-xl font-bold text-ink">
                  {isChannel && "#"}
                  {conversation.name}
                </h3>
                {(isAdmin || canManageChannel) && (
                  <IconButton size="sm" label={`Rename ${noun}`} onClick={() => setIsEditingName(true)}>
                    <Pencil size={15} />
                  </IconButton>
                )}
              </>
            )}
          </div>
          <p className="text-sm text-muted">
            {conversation.members.length} members · {adminSet.size} {adminSet.size === 1 ? "admin" : "admins"}
          </p>
        </div>

        <GroupDetails conversation={conversation} canEdit={isAdmin} />

        {canManageChannel && (
          <>
            <div className="mb-5 space-y-3 rounded-2xl border border-line bg-elevated/50 p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">Private channel</p>
                  <p className="text-xs text-muted">Only invited people can find it.</p>
                </div>
                <input
                  type="checkbox"
                  checked={conversation.visibility === "private"}
                  disabled={busy === "visibility"}
                  onChange={(e) =>
                    run("visibility", () =>
                      dispatch(
                        updateChannel(conversation._id, { visibility: e.target.checked ? "private" : "public" }),
                      ),
                    )
                  }
                  className="h-4 w-4 rounded border-line text-accent"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-line pt-3">
                <div>
                  <p className="text-sm font-semibold text-ink">Only admins can post</p>
                  <p className="text-xs text-muted">Good for announcements.</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(conversation.onlyAdminsCanPost)}
                  disabled={busy === "settings"}
                  onChange={(e) =>
                    run("settings", () =>
                      dispatch(updateChannel(conversation._id, { onlyAdminsCanPost: e.target.checked })),
                    )
                  }
                  className="h-4 w-4 rounded border-line text-accent"
                />
              </label>
              <Button
                size="sm"
                variant="outline"
                loading={busy === "archive"}
                startIcon={conversation.archivedAt ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                onClick={() =>
                  run("archive", () => dispatch(archiveChannel(conversation._id, !conversation.archivedAt)))
                }
              >
                {conversation.archivedAt ? "Unarchive channel" : "Archive channel"}
              </Button>
            </div>
            <WebhooksSection channelId={conversation._id} />
          </>
        )}

        {(isAdmin || canManageChannel) && (
          <div className="mb-5 space-y-3 rounded-2xl border border-line bg-elevated/50 p-3.5">
            {!isChannel && (
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">Only admins can post</p>
                  <p className="text-xs text-muted">Restrict sending messages to group admins.</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(conversation.onlyAdminsCanPost)}
                  disabled={busy === "settings"}
                  onChange={(e) =>
                    run("settings", () =>
                      dispatch(updateGroupSettings(conversation._id, { onlyAdminsCanPost: e.target.checked })),
                    )
                  }
                  className="h-4 w-4 rounded border-line text-accent"
                />
              </label>
            )}

            <div className={!isChannel ? "border-t border-line pt-3" : ""}>
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                <Link2 size={13} /> {isChannel ? "Single-channel guest link" : "Group invite link"}
              </p>
              {inviteUrl ? (
                <div className="space-y-2">
                  <p className="truncate rounded-xl bg-surface px-3 py-2 font-mono text-xs text-ink">
                    {inviteUrl}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="soft" startIcon={<Copy size={14} />} onClick={copyInvite}>
                      Copy
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={busy === "invite"}
                      startIcon={<RefreshCw size={14} />}
                      onClick={() => run("invite", () => dispatch(generateGroupInviteLink(conversation._id)))}
                    >
                      Reset
                    </Button>
                    <Button
                      size="sm"
                      variant="danger-soft"
                      loading={busy === "revoke"}
                      onClick={() => run("revoke", () => dispatch(revokeGroupInviteLink(conversation._id)))}
                    >
                      Revoke
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="soft"
                  loading={busy === "invite"}
                  startIcon={<Link2 size={14} />}
                  onClick={() => run("invite", () => dispatch(generateGroupInviteLink(conversation._id)))}
                >
                  Create invite link
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-ink">Members</h4>
          {isAdmin && (
            <Button size="sm" variant="soft" startIcon={<UserPlus size={15} />} onClick={() => setAddMemberOpen(true)}>
              Add
            </Button>
          )}
        </div>

        <ul className="-mx-2 mb-6 flex flex-col">
          {conversation.members.map((member) => {
            const memberIsAdmin = adminSet.has(member._id);
            return (
              <li key={member._id} className="flex items-center gap-3 rounded-2xl px-2 py-2">
                <Avatar src={member.avatar} name={member.username} size={40} presence={member.online ? "online" : "offline"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">
                    {member.username}
                    {member._id === currentUser._id && <span className="text-muted"> (you)</span>}
                  </p>
                </div>
                {memberIsAdmin && <Chip tone="accent">Admin</Chip>}
                {isAdmin && member._id !== currentUser._id && (
                  <div className="flex items-center gap-1">
                    <IconButton
                      size="sm"
                      label={memberIsAdmin ? `Remove admin from ${member.username}` : `Make ${member.username} admin`}
                      disabled={busy === `admin_${member._id}`}
                      onClick={() =>
                        run(`admin_${member._id}`, () =>
                          dispatch(updateGroupAdmins(conversation._id, member._id, !memberIsAdmin)),
                        )
                      }
                    >
                      {memberIsAdmin ? <ShieldOff size={16} /> : <Shield size={16} />}
                    </IconButton>
                    <IconButton
                      tone="danger"
                      size="sm"
                      label={`Remove ${member.username}`}
                      disabled={busy === `remove_${member._id}`}
                      onClick={() => removeMember(member._id)}
                    >
                      <UserX size={17} />
                    </IconButton>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="flex flex-col gap-2">
          <Button
            fullWidth
            variant="outline"
            loading={busy === "leave"}
            startIcon={<LogOut size={17} />}
            onClick={leave}
          >
            Leave {noun}
          </Button>
          {isAdmin && (
            <Button
              fullWidth
              variant="danger-soft"
              loading={busy === "delete"}
              startIcon={<Trash2 size={17} />}
              onClick={deleteGroup}
            >
              Delete {noun}
            </Button>
          )}
        </div>
      </Modal>

      <AddMemberModal
        open={isAddMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        conversation={conversation}
      />
    </>
  );
};

export default GroupInfoModal;
