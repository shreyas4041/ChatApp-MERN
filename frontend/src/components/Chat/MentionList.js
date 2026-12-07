import React from "react";
import { Avatar } from "../ui";
import { mentionCandidatesFor } from "../../utils/mentions";
import { useSelector } from "react-redux";

// People, user groups and @channel/@here matching what is being typed.
export const useMentionCandidates = (query, conversation) => {
  const currentUserId = useSelector((state) => state.auth.user?._id);
  const workspaces = useSelector((state) => state.workspaces.list);
  return mentionCandidatesFor(query, conversation, workspaces, currentUserId);
};

const MentionList = ({ candidates, onPick }) =>
  candidates.length > 0 && (
    <div className="mb-2 max-w-xs rounded-2xl border border-line bg-surface p-1.5 shadow-soft">
      {candidates.map((m) => (
        <button
          key={m._id}
          type="button"
          onClick={() => onPick(m.username)}
          className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-sm hover:bg-elevated"
        >
          <Avatar src={m.avatar} name={m.username} size={26} />
          <span className="font-semibold text-ink">@{m.username}</span>
          <span className="truncate text-xs text-muted">
            {m.hint || [m.firstName, m.lastName].filter(Boolean).join(" ")}
          </span>
        </button>
      ))}
    </div>
  );

export default MentionList;
