import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Headphones, Pin, X } from "lucide-react";
import { togglePinMessage } from "../../../redux/actions/chatActions";
import { useTranslation } from "../../../i18n";
import { Alert, Button, IconButton } from "../../ui";

const LiveBanner = ({ children, action, onAction }) => (
  <div className="mx-3 mb-2 flex items-center justify-between gap-3 rounded-2xl bg-success/15 px-4 py-2 text-sm sm:mx-5">
    <span className="flex items-center gap-2 font-semibold text-ink">{children}</span>
    <Button size="sm" onClick={onAction}>
      {action}
    </Button>
  </div>
);

/** A running huddle or group call, shown under the header. */
export const CallBanners = ({ isChannel, huddleCount, activeGroupCall, onHuddle }) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  if (isChannel) {
    return huddleCount > 0 ? (
      <LiveBanner action={t("chat.join")} onAction={onHuddle}>
        <Headphones size={16} /> {t("chat.huddleCount", { count: huddleCount })}
      </LiveBanner>
    ) : null;
  }
  return activeGroupCall ? (
    <LiveBanner action={t("chat.joinCall")} onAction={() => navigate(`/meet/${activeGroupCall.code}`)}>
      {t("chat.groupCallLive", { count: activeGroupCall.participantCount || 1 })}
    </LiveBanner>
  ) : null;
};

/** The pinned messages; clicking cycles through them. */
export const PinnedBar = ({ conversation, canUnpin, onJump }) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const pins = (conversation.pinnedMessages || []).filter((p) => p?.message);
  if (!pins.length) return null;
  const current = pins[index % pins.length];

  return (
    <div className="mx-3 mb-2 flex items-center gap-3 rounded-2xl border border-line bg-elevated px-3.5 py-2 sm:mx-5">
      <Pin size={15} className="shrink-0 rotate-45 text-accent" />
      <button
        type="button"
        onClick={() => {
          onJump(current.message._id);
          if (pins.length > 1) setIndex((i) => i + 1);
        }}
        className="min-w-0 flex-1 text-left"
      >
        <p className="text-[11px] font-semibold text-accent">
          {t("chat.pinned")} {pins.length > 1 ? `(${(index % pins.length) + 1}/${pins.length})` : ""}
        </p>
        <p className="truncate text-xs text-ink">
          {current.message.content || current.message.fileName || `[${current.message.type}]`}
        </p>
      </button>
      {canUnpin && (
        <IconButton
          size="sm"
          label={t("chat.unpin")}
          onClick={() => dispatch(togglePinMessage(conversation._id, current.message._id))}
        >
          <X size={15} />
        </IconButton>
      )}
    </div>
  );
};

/** Why you cannot post here, if you cannot. */
export const ChatNotices = ({ isBlocked, otherBlockedByMe, adminsOnlyBlocked, archived, isChannel, onUnblock }) => {
  const { t } = useTranslation();
  return (
    <>
      {isBlocked && (
        <Alert
          tone="warning"
          className="mx-3 mt-3"
          action={
            otherBlockedByMe ? (
              <Button size="sm" onClick={onUnblock}>
                {t("chat.unblock")}
              </Button>
            ) : null
          }
        >
          {otherBlockedByMe ? t("chat.youBlocked") : t("chat.cantMessage")}
        </Alert>
      )}
      {adminsOnlyBlocked && !archived && (
        <Alert tone="info" className="mx-3 mt-2">
          {isChannel ? t("chat.adminsOnlyChannel") : t("chat.adminsOnlyGroup")}
        </Alert>
      )}
      {archived && (
        <Alert tone="info" className="mx-3 mt-2">
          {t("chat.archivedNotice")}
        </Alert>
      )}
    </>
  );
};
