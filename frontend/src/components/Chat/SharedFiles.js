import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Link2,
  Mic,
  Music,
  Video,
} from "lucide-react";
import { fetchSharedMedia } from "../../redux/actions/chatActions";
import { API_URL } from "../../api";

const fileUrl = (path) => `${API_URL?.replace("/api", "") || ""}${path}`;

const SECTIONS = [
  { key: "photos", icon: ImageIcon, color: "text-sky-400", one: "photo", many: "photos" },
  { key: "videos", icon: Video, color: "text-purple-400", one: "video", many: "videos" },
  { key: "files", icon: FileText, color: "text-amber-400", one: "file", many: "files" },
  { key: "audio", icon: Music, color: "text-emerald-400", one: "audio file", many: "audio files" },
  { key: "links", icon: Link2, color: "text-orange-400", one: "shared link", many: "shared links" },
  { key: "voice", icon: Mic, color: "text-rose-400", one: "voice message", many: "voice messages" },
];

const ItemList = ({ sectionKey, items }) => {
  if (sectionKey === "photos") {
    return (
      <div className="grid grid-cols-3 gap-2 pb-2">
        {items.map((item) => (
          <a key={item._id} href={fileUrl(item.fileUrl)} target="_blank" rel="noopener noreferrer">
            <img
              src={fileUrl(item.fileUrl)}
              alt={item.fileName || "Photo"}
              loading="lazy"
              className="aspect-square w-full rounded-xl bg-elevated object-cover transition hover:opacity-85"
            />
          </a>
        ))}
      </div>
    );
  }
  return (
    <ul className="pb-2">
      {items.map((item) => (
        <li key={item._id}>
          <a
            href={sectionKey === "links" ? item.url : fileUrl(item.fileUrl)}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="block truncate rounded-lg px-2 py-1.5 text-xs text-accent hover:bg-elevated"
          >
            {sectionKey === "links"
              ? item.url
              : sectionKey === "voice"
                ? new Date(item.timestamp).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
                : item.fileName || "File"}
          </a>
        </li>
      ))}
    </ul>
  );
};

const SharedFiles = ({ conversationId }) => {
  const dispatch = useDispatch();
  const media = useSelector((state) => state.chat.sharedMedia[conversationId]);
  // Refresh when the newest message changes (a new file may have arrived).
  const lastMessageId = useSelector((state) => state.chat.messages[state.chat.messages.length - 1]?._id);
  const [open, setOpen] = useState("photos");

  useEffect(() => {
    dispatch(fetchSharedMedia(conversationId));
  }, [dispatch, conversationId, lastMessageId]);

  const nonEmpty = SECTIONS.filter(({ key }) => (media?.[key]?.count || 0) > 0);

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">Files &amp; Media</h3>
      {nonEmpty.length === 0 ? (
        <p className="py-2 text-xs text-muted">No shared files yet.</p>
      ) : (
        nonEmpty.map(({ key, icon: Icon, color, one, many }) => {
          const group = media[key];
          const expanded = open === key;
          return (
            <div key={key}>
              <button
                type="button"
                onClick={() => setOpen(expanded ? null : key)}
                aria-expanded={expanded}
                className="flex w-full items-center gap-3 rounded-xl py-2 text-left text-[13px] text-ink transition hover:text-accent"
              >
                <Icon size={17} strokeWidth={1.9} className={color} />
                <span className="flex-1">
                  {group.count.toLocaleString()} {group.count === 1 ? one : many}
                </span>
                {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {expanded && <ItemList sectionKey={key} items={group.items} />}
            </div>
          );
        })
      )}
    </div>
  );
};

export default SharedFiles;
