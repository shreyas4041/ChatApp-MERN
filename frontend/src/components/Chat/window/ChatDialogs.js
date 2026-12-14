import React from "react";
import { useDispatch } from "react-redux";
import GroupInfoModal from "../GroupInfoModal";
import AddMemberModal from "../AddMemberModal";
import PollModal from "../PollModal";
import ScheduleMessageModal from "../ScheduleMessageModal";
import LocationContactModal from "../LocationContactModal";
import StarredMessagesModal from "../StarredMessagesModal";
import ReadReceiptsModal from "../ReadReceiptsModal";
import ForwardMessageModal from "../ForwardMessageModal";
import ReminderModal from "../ReminderModal";
import WallpaperModal from "../WallpaperModal";
import BlockedUsersList from "../../BlockUserList/BlockedUsersList";
import ReportUserModal from "../../Safety/ReportUserModal";
import {
  clearConversationMessages,
  createPollAction,
  deleteMessages,
  forwardMessagesAction,
} from "../../../redux/actions/chatActions";
import { useTranslation } from "../../../i18n";
import { Button, Modal } from "../../ui";

/** Every pop-up the chat window can show. `dialog` is `{ name, ...details }`. */
const ChatDialogs = ({
  dialog,
  onClose,
  conversation,
  currentUser,
  isGroup,
  isGroupAdmin,
  replyTo,
  selected,
  onSelectionDone,
  onSend,
  onJump,
}) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const is = (name) => dialog?.name === name;

  const forward = (targets) => {
    onClose();
    // Keep the original order, whatever order they were ticked in.
    const ordered = [...selected].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    dispatch(forwardMessagesAction(ordered, targets));
    onSelectionDone();
  };
  const removeSelected = (scope) => {
    onClose();
    dispatch(deleteMessages(selected, scope));
    onSelectionDone();
  };
  const clear = (scope) => {
    onClose();
    dispatch(clearConversationMessages(conversation._id, scope));
  };

  return (
    <>
      {is("forward") && (
        <ForwardMessageModal open messageCount={selected?.length || 1} onClose={onClose} onSelect={forward} />
      )}
      <Modal
        open={is("bulkDelete")}
        onClose={onClose}
        title={t("chat.deleteTitle", { count: selected?.length || 0 })}
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button variant="outline" onClick={() => removeSelected("me")}>
              {t("chat.deleteForMe")}
            </Button>
            {selected?.every((m) => m.sender?._id === currentUser._id) && (
              <Button variant="danger" onClick={() => removeSelected("everyone")}>
                {t("chat.deleteForEveryone")}
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm text-muted">{t("chat.deleteHint")}</p>
      </Modal>
      {is("remind") && <ReminderModal message={dialog.message} onClose={onClose} />}
      <WallpaperModal open={is("wallpaper")} onClose={onClose} conversation={conversation} />

      {isGroup && <AddMemberModal open={is("addPeople")} onClose={onClose} conversation={conversation} />}
      {isGroup && (
        <GroupInfoModal
          open={is("groupInfo")}
          onClose={onClose}
          conversation={conversation}
          currentUser={currentUser}
        />
      )}
      <Modal open={is("blockedUsers")} onClose={onClose} bare size="sm" className="sm:h-[70dvh]">
        <BlockedUsersList onClose={onClose} />
      </Modal>
      <PollModal
        open={is("poll")}
        onClose={onClose}
        onSubmit={(payload) =>
          dispatch(createPollAction({ conversationId: conversation._id, replyTo: replyTo?._id, ...payload }))
        }
      />
      <ScheduleMessageModal
        open={is("schedule")}
        onClose={onClose}
        conversationId={conversation._id}
        initialText={is("schedule") ? dialog.text : ""}
        replyTo={replyTo}
      />
      <LocationContactModal
        open={is("share")}
        onClose={onClose}
        initialTab={is("share") ? dialog.tab : "location"}
        onSendLocation={(loc) => onSend(loc.label || "Shared location", "location", { location: loc })}
        onSendContact={(c) => onSend(`@${c.username}`, "contact", { sharedContact: c })}
      />
      <StarredMessagesModal
        open={is("starred")}
        onClose={onClose}
        conversationId={conversation._id}
        onJump={(msg) => onJump(msg._id)}
      />
      <ReadReceiptsModal
        open={is("readBy")}
        onClose={onClose}
        message={is("readBy") ? dialog.message : null}
        members={conversation.members || []}
      />
      <ReportUserModal
        open={is("report")}
        onClose={onClose}
        reportedUser={is("report") ? dialog.user : undefined}
        conversationId={conversation._id}
        message={is("report") ? dialog.message : undefined}
      />
      <Modal
        open={is("clear")}
        onClose={onClose}
        title={t("chat.clearTitle")}
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button variant="outline" onClick={() => clear("me")}>
              {t("chat.clearForMe")}
            </Button>
            {(!isGroup || isGroupAdmin) && (
              <Button variant="danger" onClick={() => clear("everyone")}>
                {t("chat.clearForEveryone")}
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm text-muted">{t("chat.clearHint")}</p>
      </Modal>
    </>
  );
};

export default ChatDialogs;
