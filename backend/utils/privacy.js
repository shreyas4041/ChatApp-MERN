const idOf = (value) => String(value?._id || value);

/**
 * Masks `online` and `lastSeen` on a user object according to that user's
 * privacy preferences relative to `viewerId`.
 */
const applyPrivacy = (userDoc, viewerId) => {
  if (!userDoc) return userDoc;
  const user = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  const targetId = idOf(user._id);
  const viewer = viewerId ? String(viewerId) : null;

  if (viewer && targetId === viewer) {
    return user;
  }

  const privacy = user.privacy || {};
  const showOnline = privacy.showOnlineStatus || "everyone";
  const showLastSeen = privacy.showLastSeen || "everyone";
  const friendsList = (user.friends || []).map(idOf);
  const isFriend = Boolean(viewer && friendsList.includes(viewer));

  const canSeeOnline =
    showOnline === "everyone" || (showOnline === "friends" && isFriend);
  const canSeeLastSeen =
    showLastSeen === "everyone" || (showLastSeen === "friends" && isFriend);

  if (!canSeeOnline) {
    user.online = false;
    user.onlineHidden = true;
  }
  if (!canSeeLastSeen) {
    user.lastSeen = null;
    user.lastSeenHidden = true;
  }

  // Never leak raw friends array or private settings on public projections.
  delete user.friends;
  return user;
};

const canViewerSeePresence = (targetUser, viewerId, field = "showOnlineStatus") => {
  if (!targetUser) return false;
  if (viewerId && idOf(targetUser._id) === String(viewerId)) return true;
  const setting = targetUser.privacy?.[field] || "everyone";
  if (setting === "everyone") return true;
  if (setting === "nobody") return false;
  const friends = (targetUser.friends || []).map(idOf);
  return Boolean(viewerId && friends.includes(String(viewerId)));
};

module.exports = { applyPrivacy, canViewerSeePresence };
