import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { Trash2 } from "lucide-react";
import api from "../../api";
import { saveConversationDraft } from "../../redux/actions/chatActions";
import { discardLocalDraft, draftOf } from "../../utils/drafts";
import { SHOW_CHAT_EVENT } from "../../utils/chat";
import { useTranslation } from "../../i18n";
import { IconButton, Modal } from "../ui";

/** Every message you started and haven't sent, across your chats. */
const DraftsModal = ({ conversations, currentUserId, nameFor, onSelect, onClose }) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  // The sidebar may be showing one folder only, so ask for every chat.
  const [all, setAll] = useState(null);
  const [discarded, setDiscarded] = useState([]);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/conversations?archived=false")
      .then(({ data }) => !cancelled && setAll(data))
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, []);

  const drafts = (all || conversations)
    .map((conversation) => ({ conversation, text: draftOf(currentUserId, conversation) }))
    .filter(({ conversation, text }) => text && !discarded.includes(conversation._id));

  const open = (conversation) => {
    onClose();
    onSelect(conversation);
    window.dispatchEvent(new Event(SHOW_CHAT_EVENT));
  };

  const discard = (id) => {
    discardLocalDraft(currentUserId, id);
    dispatch(saveConversationDraft(id, ""));
    setDiscarded((list) => [...list, id]);
  };

  return (
    <Modal open onClose={onClose} title={t("side.drafts")}>
      {drafts.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">{t("drafts.empty")}</p>
      ) : (
        <ul className="space-y-1">
          {drafts.map(({ conversation, text }) => (
            <li key={conversation._id} className="flex items-center gap-2 rounded-2xl bg-elevated pr-2">
              <button
                type="button"
                onClick={() => open(conversation)}
                className="min-w-0 flex-1 px-3 py-2.5 text-left"
              >
                <span className="block truncate text-sm font-semibold text-ink">{nameFor(conversation)}</span>
                <span className="block truncate text-xs text-muted">{text}</span>
              </button>
              <IconButton
                size="sm"
                tone="danger"
                label={t("drafts.discard", { name: nameFor(conversation) })}
                onClick={() => discard(conversation._id)}
              >
                <Trash2 size={15} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

export default DraftsModal;
