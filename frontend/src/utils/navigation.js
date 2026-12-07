// The chat above (-1) or below (+1) the current one, wrapping around. With
// `unreadCounts` given, chats without unread messages are skipped.
export const nextConversationId = (conversations, currentId, step, unreadCounts = null) => {
  const count = conversations.length;
  if (!count) return null;
  let index = conversations.findIndex((c) => c._id === currentId);
  if (index < 0) index = step > 0 ? -1 : count;
  for (let i = 0; i < count; i += 1) {
    index = (index + step + count) % count;
    const { _id } = conversations[index];
    if (_id !== currentId && (!unreadCounts || unreadCounts[_id] > 0)) return _id;
  }
  return null;
};
