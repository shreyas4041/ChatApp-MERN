import React from "react";
import { CustomEmoji } from "../../utils/richText";
import { Avatar, Modal } from "../ui";

export const ReactionGlyph = ({ value, emojis }) => {
  const custom = /^:(.+):$/.exec(value);
  const emoji = custom && emojis.find((e) => e.name === custom[1]);
  return emoji ? <CustomEmoji emoji={emoji} /> : <span>{value}</span>;
};

// "Who reacted" list.
const ReactionsModal = ({ open, onClose, reactions = [], members = [], emojis = [] }) => (
  <Modal open={open} onClose={onClose} title="Reactions" size="sm" mobileFull={false}>
    <ul className="flex flex-col gap-1">
      {reactions.map((reaction, i) => {
        const id = reaction.user?._id || reaction.user;
        const user = reaction.user?.username ? reaction.user : members.find((m) => m._id === id);
        return (
          <li key={id || i} className="flex items-center gap-3 py-1.5">
            <Avatar src={user?.avatar} name={user?.username} size={36} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
              {user?.username || "Someone"}
            </span>
            <span className="text-xl">
              <ReactionGlyph value={reaction.emoji} emojis={emojis} />
            </span>
          </li>
        );
      })}
    </ul>
  </Modal>
);

export default ReactionsModal;
