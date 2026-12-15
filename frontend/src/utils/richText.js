import React from "react";
import { fileUrlOf } from "./chat";
import { cn } from "../components/ui/cn";

// ```block```, `code`, links, @mentions, :custom_emoji:, **bold**, *bold*, _italic_, ~strike~
const TOKENS = new RegExp(
  [
    "```([\\s\\S]+?)```",
    "`([^`\\n]+)`",
    "(https?:\\/\\/[^\\s<]+)",
    "(?<![\\p{L}\\p{N}])(@[\\p{L}\\p{N}_.-]{2,40})",
    ":([a-z0-9_+-]{2,32}):",
    "\\*\\*(?=\\S)([^\\n]*?\\S)\\*\\*",
    "(?<![\\p{L}\\p{N}*])\\*(?=\\S)([^*\\n]*?\\S)\\*(?![\\p{L}\\p{N}*])",
    "(?<![\\p{L}\\p{N}_])_(?=\\S)([^_\\n]*?\\S)_(?![\\p{L}\\p{N}_])",
    "(?<![\\p{L}\\p{N}~])~(?=\\S)([^~\\n]*?\\S)~(?![\\p{L}\\p{N}~])",
  ].join("|"),
  "gu",
);

const BROADCAST = ["channel", "here", "everyone"];

export const CustomEmoji = ({ emoji, className }) => (
  <img
    src={fileUrlOf(emoji.url)}
    alt={`:${emoji.name}:`}
    title={`:${emoji.name}:`}
    className={cn("inline-block h-[1.35em] w-[1.35em] object-contain align-text-bottom", className)}
  />
);

// Returns React nodes only (never HTML strings), so message text cannot inject markup.
export const renderRichText = (text = "", options = {}) => {
  const { currentUsername, isOwn, emojis = [] } = options;
  const nodes = [];
  let last = 0;
  let key = 0;

  for (const match of text.matchAll(TOKENS)) {
    const [whole, block, code, url, mention, emojiName, bold2, bold, italic, strike] = match;
    if (match.index > last) nodes.push(text.slice(last, match.index));
    last = match.index + whole.length;
    key += 1;

    if (block !== undefined) {
      nodes.push(
        <pre
          key={key}
          className="my-1 overflow-x-auto whitespace-pre rounded-lg bg-black/20 p-2.5 font-mono text-[13px]"
        >
          {block.replace(/^\n|\n$/g, "")}
        </pre>,
      );
    } else if (code !== undefined) {
      nodes.push(
        <code key={key} className="rounded bg-black/15 px-1 py-0.5 font-mono text-[0.9em]">
          {code}
        </code>,
      );
    } else if (url !== undefined) {
      nodes.push(
        <a
          key={key}
          href={url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="underline underline-offset-2"
        >
          {url}
        </a>,
      );
    } else if (mention !== undefined) {
      const name = mention.slice(1).replace(/[.-]+$/, "").toLowerCase();
      const isMe = BROADCAST.includes(name) || name === currentUsername?.toLowerCase();
      nodes.push(
        <span
          key={key}
          className={cn(
            "rounded px-1 py-0.5 font-semibold",
            isMe ? "bg-warn/25 text-ink" : isOwn ? "bg-accent/20 text-accent" : "bg-accent/15 text-accent",
          )}
        >
          {mention}
        </span>,
      );
    } else if (emojiName !== undefined) {
      const emoji = emojis.find((e) => e.name === emojiName);
      nodes.push(emoji ? <CustomEmoji key={key} emoji={emoji} /> : whole);
    } else {
      const Tag = bold2 !== undefined || bold !== undefined ? "strong" : italic !== undefined ? "em" : "s";
      nodes.push(<Tag key={key}>{renderRichText(bold2 ?? bold ?? italic ?? strike, options)}</Tag>);
    }
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
};
