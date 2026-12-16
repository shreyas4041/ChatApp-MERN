import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { fileUrlOf } from "./chat";
import { cn } from "../components/ui/cn";

const CodeBlock = ({ raw }) => {
  const [copied, setCopied] = useState(false);
  const cleaned = raw.replace(/^\n|\n$/g, "");
  const match = cleaned.match(/^([a-zA-Z0-9_+-]{1,20})\n([\s\S]*)$/);
  const lang = match ? match[1] : "code";
  const code = match ? match[2] : cleaned;

  const copy = (e) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => { });
  };

  return (
    <div className="my-1.5 overflow-hidden rounded-xl border border-line/70 bg-black/25 dark:bg-black/45">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1 text-[11px] text-muted">
        <span className="font-mono uppercase tracking-wider">{lang}</span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-ink/80 transition hover:bg-white/10"
        >
          {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto whitespace-pre p-2.5 font-mono text-[13px] leading-relaxed">
        {code}
      </pre>
    </div>
  );
};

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
      nodes.push(<CodeBlock key={key} raw={block} />);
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
