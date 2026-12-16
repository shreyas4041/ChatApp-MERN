import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Paperclip, SendHorizontal, Smile, X } from "lucide-react";
import MessageItem from "./MessageItem";
import PendingMessages from "./PendingMessages";
import ReminderModal from "./ReminderModal";
import EmojiPicker from "./EmojiPicker";
import MentionList, { useMentionCandidates } from "./MentionList";
import useCustomEmojis from "../../hooks/useCustomEmojis";
import { mentionQueryAt } from "../../utils/mentions";
import { sendMessageAction, uploadFileAction } from "../../redux/actions/chatActions";
import { compressImage } from "../../utils/imageCompression";
import { closeThread } from "../../redux/actions/threadActions";
import { isAdminOf } from "../../utils/chat";
import { IconButton, Popover, Spinner } from "../ui";

const ThreadComposer = ({ conversation, rootId }) => {
  const dispatch = useDispatch();
  const customEmojis = useCustomEmojis(conversation);
  const [text, setText] = useState("");
  const [mentionQuery, setMentionQuery] = useState(null);
  const [emojiAnchor, setEmojiAnchor] = useState(null);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const candidates = useMentionCandidates(mentionQuery, conversation);

  const change = (value, cursor) => {
    setText(value);
    setMentionQuery(mentionQueryAt(value, cursor ?? value.length));
  };

  const send = () => {
    const content = text.trim();
    if (!content) return;
    dispatch(
      sendMessageAction({ conversationId: conversation._id, content, type: "text", threadRoot: rootId }),
    );
    change("");
  };

  return (
    <div className="shrink-0 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1">
      <MentionList
        candidates={candidates}
        onPick={(username) => {
          change(`${text.replace(/@[a-zA-Z0-9_.-]*$/, "")}@${username} `);
          inputRef.current?.focus();
        }}
      />
      <div className="flex items-end gap-1 rounded-3xl bg-elevated px-2 py-1.5">
        <IconButton size="sm" label="Attach file" onClick={() => fileRef.current?.click()}>
          <Paperclip size={18} />
        </IconButton>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={async (e) => {
            const files = Array.from(e.target.files || []).slice(0, 10);
            e.target.value = "";
            for (const file of files) {
              await dispatch(uploadFileAction(await compressImage(file), conversation._id, { threadRoot: rootId }));
            }
          }}
        />
        <textarea
          ref={inputRef}
          rows={Math.min(4, text.split("\n").length)}
          value={text}
          maxLength={5000}
          aria-label="Reply in thread"
          placeholder="Reply…"
          onChange={(e) => change(e.target.value, e.target.selectionStart)}
          onKeyDown={(e) => {
            if (candidates.length && e.key === "Tab") {
              e.preventDefault();
              change(`${text.replace(/@[a-zA-Z0-9_.-]*$/, "")}@${candidates[0].username} `);
            } else if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          className="max-h-28 min-w-0 flex-1 resize-none self-center bg-transparent py-1 text-sm text-ink outline-none placeholder:text-faint focus-visible:ring-0"
        />
        <IconButton size="sm" label="Emoji" onClick={(e) => setEmojiAnchor(e.currentTarget)}>
          <Smile size={18} />
        </IconButton>
        <IconButton size="sm" label="Send reply" onClick={send} disabled={!text.trim()}>
          <SendHorizontal size={18} />
        </IconButton>
      </div>
      <Popover
        open={Boolean(emojiAnchor)}
        anchorEl={emojiAnchor}
        onClose={() => setEmojiAnchor(null)}
        placement="top-end"
        className="w-80"
      >
        <EmojiPicker customEmojis={customEmojis} onPick={(emoji) => change(text + emoji)} />
      </Popover>
    </div>
  );
};

const ThreadPanel = () => {
  const dispatch = useDispatch();
  const { rootId, root, replies, loading } = useSelector((state) => state.thread);
  const conversation = useSelector((state) => state.chat.activeConversation);
  const currentUser = useSelector((state) => state.auth.user);
  const [remindFor, setRemindFor] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [replies.length, rootId]);

  if (!rootId || !conversation) return null;

  const isAdmin = isAdminOf(conversation, currentUser._id);
  const archived = Boolean(conversation.archivedAt);
  const adminsOnly = conversation.onlyAdminsCanPost && !isAdmin && !conversation.isChannel;

  const renderMessage = (message) => (
    <MessageItem
      key={message._id}
      message={message}
      inThread
      isOwnMessage={message.sender?._id === currentUser._id && !message.botName}
      isAdmin={isAdmin}
      onRemind={setRemindFor}
    />
  );

  return (
    <section aria-label="Thread" className="flex h-full min-h-0 flex-col overflow-hidden rounded-[22px] bg-surface">
      <header className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="flex-1 text-base font-semibold text-ink">Thread</h2>
        <IconButton size="sm" label="Close thread" onClick={() => dispatch(closeThread())}>
          <X size={18} />
        </IconButton>
      </header>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {loading || !root ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : (
          <>
            {renderMessage(root)}
            <p className="my-3 flex items-center gap-3 text-xs font-semibold text-muted">
              {replies.length === 1 ? "1 reply" : `${replies.length} replies`}
              <span className="h-px flex-1 bg-line" />
            </p>
            {replies.map(renderMessage)}
            <PendingMessages conversationId={conversation._id} threadRoot={rootId} />
            <div ref={endRef} />
          </>
        )}
      </div>
      {!archived && !adminsOnly && <ThreadComposer key={rootId} conversation={conversation} rootId={rootId} />}
      {remindFor && <ReminderModal message={remindFor} onClose={() => setRemindFor(null)} />}
    </section>
  );
};

export default ThreadPanel;
