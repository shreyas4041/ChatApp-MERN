const keyFor = (userId, conversationId) =>
  `orbit_draft:${userId || "anon"}:${conversationId}`;

export const loadLocalDraft = (userId, conversationId) => {
  if (!conversationId) return { text: "", replyTo: null };
  try {
    const raw = localStorage.getItem(keyFor(userId, conversationId));
    if (!raw) return { text: "", replyTo: null };
    const parsed = JSON.parse(raw);
    return {
      text: typeof parsed.text === "string" ? parsed.text : "",
      replyTo: parsed.replyTo || null,
    };
  } catch {
    return { text: "", replyTo: null };
  }
};

export const saveLocalDraft = (userId, conversationId, text, replyTo = null) => {
  if (!conversationId) return;
  try {
    if (!text && !replyTo) {
      localStorage.removeItem(keyFor(userId, conversationId));
      return;
    }
    localStorage.setItem(
      keyFor(userId, conversationId),
      JSON.stringify({
        text: text || "",
        replyTo: replyTo
          ? {
              _id: replyTo._id,
              content: replyTo.content,
              type: replyTo.type,
              fileName: replyTo.fileName,
              sender: replyTo.sender
                ? { _id: replyTo.sender._id, username: replyTo.sender.username }
                : null,
            }
          : null,
      }),
    );
  } catch {
    // Ignore storage quota errors.
  }
};

// The unsent text for a chat: this browser's copy first, else the server's.
export const draftOf = (userId, conversation) =>
  (loadLocalDraft(userId, conversation._id).text || conversation.draft || "").trim();

// Tells an open message box that its draft was deleted from the Drafts list.
export const DRAFT_DISCARDED = "vynora:draft-discarded";

export const discardLocalDraft = (userId, conversationId) => {
  saveLocalDraft(userId, conversationId, "");
  window.dispatchEvent(new CustomEvent(DRAFT_DISCARDED, { detail: conversationId }));
};
