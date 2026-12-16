import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Check } from "lucide-react";
import { closePollAction, fetchMyPollVote, votePollAction } from "../../redux/actions/chatActions";
import { useTranslation } from "../../i18n";
import { cn } from "../ui";

/** A poll inside a message bubble. */
const PollView = ({ message, isOwnMessage, isAdmin }) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const currentUserId = useSelector((s) => s.auth.user?._id);
  const poll = message.poll || {};
  const options = poll.options || [];
  const countOf = (option) => (poll.anonymous ? option.voteCount || 0 : option.votes?.length || 0);
  const counts = options.map(countOf).join(",");
  const total = options.reduce((sum, o) => sum + countOf(o), 0);
  const closed = Boolean(poll.closed || (poll.closesAt && new Date(poll.closesAt).getTime() <= Date.now()));

  // An anonymous poll does not say who voted, so ask for our own choice.
  const [myVotes, setMyVotes] = useState([]);
  useEffect(() => {
    if (!poll.anonymous) return undefined;
    let alive = true;
    Promise.resolve(dispatch(fetchMyPollVote(message._id)))
      .then((votes) => alive && Array.isArray(votes) && setMyVotes(votes))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [dispatch, message._id, poll.anonymous, counts]);

  const votedFor = (option) =>
    poll.anonymous
      ? myVotes.includes(option._id)
      : (option.votes || []).some((v) => (v?._id || v) === currentUserId);

  const vote = async (optionId) => {
    const result = await dispatch(votePollAction(message._id, optionId));
    if (result?.myVotes) setMyVotes(result.myVotes);
  };

  return (
    <div className="w-[min(310px,72vw)] space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px] font-bold leading-snug">{poll.question}</p>
        {closed && (
          <span className="shrink-0 rounded-full bg-black/15 px-2 py-0.5 text-[10px] font-semibold">
            {t("poll.closed")}
          </span>
        )}
      </div>
      <div className="space-y-1.5">
        {options.map((option) => {
          const count = countOf(option);
          const percent = total > 0 ? Math.round((count / total) * 100) : 0;
          const voted = votedFor(option);
          return (
            <button
              key={option._id}
              type="button"
              disabled={closed}
              aria-pressed={voted}
              onClick={() => vote(option._id)}
              className={cn(
                "relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition",
                "border-line bg-surface/80 hover:border-accent",
                voted && "ring-2 ring-accent",
              )}
            >
              <div
                className="absolute inset-y-0 left-0 bg-accent/20 transition-all"
                style={{ width: `${percent}%` }}
              />
              <div className="relative flex items-center justify-between gap-2 font-medium">
                <span className="flex items-center gap-1 truncate">
                  {voted && <Check size={12} className="shrink-0 text-accent" />}
                  <span className="truncate">{option.text}</span>
                </span>
                <span className="shrink-0 opacity-80">
                  {count} ({percent}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] opacity-80">
        <span>
          {total === 1 ? t("poll.oneVote") : t("poll.votes", { count: total })}
          {poll.allowMultiple ? ` · ${t("poll.multipleChoice")}` : ""}
          {poll.anonymous ? ` · ${t("poll.anonymousTag")}` : ""}
          {!closed && poll.closesAt
            ? ` · ${t("poll.closes", {
                date: new Date(poll.closesAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }),
              })}`
            : ""}
        </span>
        {!closed && (isOwnMessage || isAdmin) && (
          <button
            type="button"
            onClick={() => dispatch(closePollAction(message._id))}
            className="shrink-0 font-semibold underline"
          >
            {t("poll.close")}
          </button>
        )}
      </div>
    </div>
  );
};

export default PollView;
