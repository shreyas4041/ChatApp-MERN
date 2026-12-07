import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Smile } from "lucide-react";
import EmojiPicker from "../Chat/EmojiPicker";
import { updateStatusMessage } from "../../redux/actions/userActions";
import { Button, IconButton, Input, Popover } from "../ui";

const PRESETS = [
  ["🟢", "Available"],
  ["📅", "In a meeting"],
  ["🎯", "Focusing"],
  ["🚗", "Commuting"],
  ["🌴", "On leave"],
];

const StatusEditor = () => {
  const dispatch = useDispatch();
  const status = useSelector((state) => state.auth.user?.status);
  const [emoji, setEmoji] = useState(status?.emoji || "");
  const [text, setText] = useState(status?.text || "");
  const [anchor, setAnchor] = useState(null);
  const [saving, setSaving] = useState(false);

  const save = async (next) => {
    setSaving(true);
    const ok = await dispatch(updateStatusMessage(next));
    setSaving(false);
    if (ok) {
      setEmoji(next.emoji);
      setText(next.text);
    }
  };

  const changed = emoji !== (status?.emoji || "") || text.trim() !== (status?.text || "");

  return (
    <section className="mb-8 rounded-2xl border border-line p-4">
      <h2 className="text-base font-semibold text-ink">Status message</h2>
      <p className="mb-3 text-sm text-muted">Your friends see this next to your name.</p>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save({ emoji, text: text.trim() });
        }}
      >
        <IconButton label="Choose status emoji" onClick={(e) => setAnchor(e.currentTarget)}>
          {emoji ? <span className="text-xl">{emoji}</span> : <Smile size={20} />}
        </IconButton>
        <Input
          aria-label="Status text"
          placeholder="What are you up to?"
          maxLength={100}
          wrapperClassName="min-w-0 flex-1"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" loading={saving} disabled={!changed}>
          Save
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map(([presetEmoji, presetText]) => (
          <button
            key={presetText}
            type="button"
            onClick={() => save({ emoji: presetEmoji, text: presetText })}
            className="rounded-full bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:text-accent"
          >
            {presetEmoji} {presetText}
          </button>
        ))}
        {(status?.text || status?.emoji) && (
          <button
            type="button"
            onClick={() => save({ emoji: "", text: "" })}
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-danger"
          >
            Clear status
          </button>
        )}
      </div>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} placement="bottom-start" className="w-80">
        <EmojiPicker
          onPick={(value) => {
            setEmoji(value);
            setAnchor(null);
          }}
        />
      </Popover>
    </section>
  );
};

export default StatusEditor;
