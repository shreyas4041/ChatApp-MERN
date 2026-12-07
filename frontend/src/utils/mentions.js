// The text after "@" at the cursor, or null when no mention is being typed.
export const mentionQueryAt = (text, cursor = text.length) => {
  const match = text.slice(0, cursor).match(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/);
  return match ? match[1] : null;
};

export const mentionCandidatesFor = (query, conversation, workspaces = [], currentUserId) => {
  if (query === null || !conversation?.isGroupChat) return [];
  const q = query.toLowerCase();
  const memberIds = new Set((conversation.members || []).map((m) => m._id));
  const people = (conversation.members || [])
    .filter((m) => m._id !== currentUserId && m.username?.toLowerCase().includes(q))
    .slice(0, 6);
  const groups = (workspaces.find((w) => w._id === conversation.workspace)?.userGroups || [])
    .filter((g) => g.handle.includes(q) && g.members.some((id) => memberIds.has(id)))
    .map((g) => ({ _id: `group-${g.handle}`, username: g.handle, hint: g.name || "User group" }));
  const broadcast = [
    { _id: "channel", username: "channel", hint: "Notify everyone here" },
    { _id: "here", username: "here", hint: "Notify people who are online" },
  ].filter((b) => b.username.startsWith(q));
  return [...people, ...groups, ...broadcast];
};
