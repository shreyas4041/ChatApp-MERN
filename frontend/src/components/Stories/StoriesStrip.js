import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ChevronLeft, ChevronRight, Eye, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { createStory, deleteStory, fetchStories, viewStory } from "../../redux/actions/storyActions";
import { fileUrlOf } from "../../utils/chat";
import { Avatar, Button, IconButton, Modal, Textarea, cn } from "../ui";

const COLORS = ["#4f46e5", "#db2777", "#ea580c", "#059669", "#0284c7", "#111827"];
const SHOW_MS = 6000;

const StoryComposer = ({ open, onClose }) => {
  const dispatch = useDispatch();
  const [text, setText] = useState("");
  const [bgColor, setBgColor] = useState(COLORS[0]);
  const [file, setFile] = useState(null);
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (open) {
      setText("");
      setFile(null);
      setPosting(false);
    }
  }, [open]);

  const post = async () => {
    setPosting(true);
    const done = await dispatch(
      createStory(file ? { file, content: text.trim() } : { type: "text", content: text.trim(), bgColor }),
    );
    setPosting(false);
    if (done) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New story"
      size="sm"
      mobileFull={false}
      footer={
        <Button onClick={post} loading={posting} disabled={!file && !text.trim()}>
          Share for 24 hours
        </Button>
      }
    >
      <Textarea
        aria-label="Story text"
        placeholder={file ? "Add a caption" : "What's happening?"}
        rows={3}
        maxLength={400}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {!file && (
        <div className="mt-3 flex gap-2">
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Background ${color}`}
              aria-pressed={color === bgColor}
              onClick={() => setBgColor(color)}
              className={cn("h-8 w-8 rounded-full", color === bgColor && "ring-2 ring-accent ring-offset-2")}
              style={{ background: color }}
            />
          ))}
        </div>
      )}
      <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm font-semibold text-accent">
        <ImagePlus size={18} />
        <span className="truncate">{file ? file.name : "Add a photo or video"}</span>
        <input type="file" accept="image/*,video/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
      </label>
      <p className="mt-3 text-xs text-muted">Only your friends can see your story.</p>
    </Modal>
  );
};

const StoryViewer = ({ group, onClose, onNextGroup }) => {
  const dispatch = useDispatch();
  const [index, setIndex] = useState(() => {
    const unseen = group.stories.findIndex((s) => !s.viewed);
    return unseen > 0 ? unseen : 0;
  });
  const [showViewers, setShowViewers] = useState(false);
  const safeIndex = Math.min(index, group.stories.length - 1);
  const story = group.stories[safeIndex];

  const next = () => (safeIndex + 1 < group.stories.length ? setIndex(safeIndex + 1) : onNextGroup());
  const previous = () => setIndex(Math.max(0, safeIndex - 1));

  useEffect(() => {
    if (story && !story.viewed && !group.isMine) dispatch(viewStory(story._id));
    setShowViewers(false);
  }, [story?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Videos move on when they finish; everything else after a few seconds.
  useEffect(() => {
    if (!story || story.type === "video" || showViewers) return undefined;
    const timer = setTimeout(next, SHOW_MS);
    return () => clearTimeout(timer);
  }, [story?._id, showViewers]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!story) return null;

  return (
    <Modal open onClose={onClose} title={`${group.author.username}'s story`} size="sm" bare>
      <div className="flex h-full min-h-[70dvh] flex-col bg-black text-white sm:rounded-3xl">
        <div className="flex gap-1 px-3 pt-3">
          {group.stories.map((s, i) => (
            <span key={s._id} className={cn("h-1 flex-1 rounded-full", i <= safeIndex ? "bg-white" : "bg-white/30")} />
          ))}
        </div>
        <div className="flex items-center gap-2 px-3 py-2">
          <Avatar src={group.author.avatar} name={group.author.username} size={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{group.isMine ? "Your story" : group.author.username}</p>
            <p className="text-xs text-white/60">
              {new Date(story.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          {group.isMine && (
            <IconButton label="Delete story" className="!text-white" onClick={() => dispatch(deleteStory(story._id))}>
              <Trash2 size={18} />
            </IconButton>
          )}
          <IconButton label="Close story" className="!text-white" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </div>

        <div
          className="relative flex min-h-0 flex-1 items-center justify-center"
          style={story.type === "text" ? { background: story.bgColor || COLORS[0] } : undefined}
        >
          {story.type === "image" && (
            <img src={fileUrlOf(story.mediaUrl)} alt={story.content || "Story"} className="max-h-[60dvh] max-w-full" />
          )}
          {story.type === "video" && (
            <video src={fileUrlOf(story.mediaUrl)} autoPlay playsInline controls onEnded={next} className="max-h-[60dvh] max-w-full" />
          )}
          {story.type === "text" && (
            <p className="whitespace-pre-wrap break-words px-8 text-center text-2xl font-semibold">{story.content}</p>
          )}
          <button type="button" aria-label="Previous story" onClick={previous} className="absolute inset-y-0 left-0 flex w-14 items-center justify-center text-white/50 hover:text-white">
            <ChevronLeft size={28} />
          </button>
          <button type="button" aria-label="Next story" onClick={next} className="absolute inset-y-0 right-0 flex w-14 items-center justify-center text-white/50 hover:text-white">
            <ChevronRight size={28} />
          </button>
        </div>

        {story.type !== "text" && story.content && <p className="px-4 py-2 text-center text-sm">{story.content}</p>}
        {group.isMine && (
          <div className="px-4 py-3">
            <button type="button" onClick={() => setShowViewers((v) => !v)} className="flex items-center gap-2 text-sm font-semibold">
              <Eye size={16} /> {story.viewers?.length || 0} viewed
            </button>
            {showViewers && (
              <p className="mt-1 max-h-24 overflow-y-auto text-xs text-white/70">
                {story.viewers?.map((v) => v.user?.username).filter(Boolean).join(", ") || "Nobody yet."}
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

const Bubble = ({ label, avatar, name, ring, onClick, add }) => (
  <button type="button" onClick={onClick} aria-label={label} className="flex w-14 shrink-0 flex-col items-center gap-1">
    <span className={cn("relative rounded-[18px] border-2 p-0.5", ring)}>
      <Avatar src={avatar} name={name} size={40} />
      {add && (
        <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-accent text-on-accent ring-2 ring-surface">
          <Plus size={12} />
        </span>
      )}
    </span>
    <span className="w-full truncate text-center text-[11px] text-muted">{add ? "Your story" : name}</span>
  </button>
);

const StoriesStrip = () => {
  const dispatch = useDispatch();
  const groups = useSelector((state) => state.stories.groups);
  const me = useSelector((state) => state.auth.user);
  const [openAuthor, setOpenAuthor] = useState(null);
  const [composing, setComposing] = useState(false);

  const mine = groups.find((g) => g.isMine);
  const others = groups.filter((g) => !g.isMine);
  const open = groups.find((g) => g.author._id === openAuthor);

  const nextGroup = () => {
    const position = others.findIndex((g) => g.author._id === openAuthor);
    setOpenAuthor(position >= 0 ? others[position + 1]?.author._id || null : null);
  };

  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto px-3 py-2">
      <div className="relative shrink-0">
        <Bubble
          add
          label={mine ? "View your story" : "Add a story"}
          avatar={me?.avatar}
          name={me?.username}
          ring={mine ? "border-accent" : "border-transparent"}
          onClick={() => {
            if (!mine) return setComposing(true);
            // Fetch again so the view count is current even if an update was missed.
            dispatch(fetchStories());
            return setOpenAuthor(mine.author._id);
          }}
        />
        {mine && (
          <button
            type="button"
            aria-label="Add another story"
            onClick={() => setComposing(true)}
            className="absolute right-0 top-7 h-6 w-6 rounded-full"
          />
        )}
      </div>
      {others.map((g) => (
        <Bubble
          key={g.author._id}
          label={`View ${g.author.username}'s story`}
          avatar={g.author.avatar}
          name={g.author.username}
          ring={g.hasUnseen ? "border-orange" : "border-line"}
          onClick={() => setOpenAuthor(g.author._id)}
        />
      ))}
      <StoryComposer open={composing} onClose={() => setComposing(false)} />
      {open && <StoryViewer key={open.author._id} group={open} onClose={() => setOpenAuthor(null)} onNextGroup={nextGroup} />}
    </div>
  );
};

export default StoriesStrip;
