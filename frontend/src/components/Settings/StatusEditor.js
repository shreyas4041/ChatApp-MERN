import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Calendar, Car, CheckCircle2, Palmtree, Target } from "lucide-react";
import { updateStatusMessage } from "../../redux/actions/userActions";
import { Button, Input } from "../ui";

const PRESETS = [
  { icon: CheckCircle2, text: "Available" },
  { icon: Calendar, text: "In a meeting" },
  { icon: Target, text: "Focusing" },
  { icon: Car, text: "Commuting" },
  { icon: Palmtree, text: "On leave" },
];

const StatusEditor = () => {
  const dispatch = useDispatch();
  const status = useSelector((state) => state.auth.user?.status);
  const [text, setText] = useState(status?.text || "");
  const [saving, setSaving] = useState(false);

  const save = async (next) => {
    setSaving(true);
    const ok = await dispatch(updateStatusMessage(next));
    setSaving(false);
    if (ok) {
      setText(next.text);
    }
  };

  const changed = text.trim() !== (status?.text || "");

  return (
    <section className="mb-8 rounded-2xl border border-line p-4">
      <h2 className="text-base font-semibold text-ink">Status message</h2>
      <p className="mb-3 text-sm text-muted">Your friends see this next to your name.</p>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save({ emoji: "", text: text.trim() });
        }}
      >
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
        {PRESETS.map(({ icon: PresetIcon, text: presetText }) => (
          <button
            key={presetText}
            type="button"
            onClick={() => save({ emoji: "", text: presetText })}
            className="inline-flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:text-accent"
          >
            <PresetIcon size={13} className="text-accent" />
            {presetText}
          </button>
        ))}
        {status?.text && (
          <button
            type="button"
            onClick={() => save({ emoji: "", text: "" })}
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-danger"
          >
            Clear status
          </button>
        )}
      </div>
    </section>
  );
};

export default StatusEditor;
