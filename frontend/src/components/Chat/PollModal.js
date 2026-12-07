import React, { useState } from "react";
import { BarChart3, Plus, Trash2 } from "lucide-react";
import { Alert, Button, Input, Modal } from "../ui";

const PollModal = ({ open, onClose, onSubmit }) => {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const addOption = () => {
    if (options.length < 10) setOptions([...options, ""]);
  };

  const removeOption = (idx) => {
    if (options.length > 2) setOptions(options.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const q = question.trim();
    const clean = options.map((o) => o.trim()).filter(Boolean);
    if (!q) return setError("Please enter a poll question.");
    if (clean.length < 2) return setError("Please enter at least 2 options.");
    setSubmitting(true);
    setError("");
    try {
      await onSubmit({ question: q, options: clean, allowMultiple });
      setQuestion("");
      setOptions(["", ""]);
      setAllowMultiple(false);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create poll.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create poll" size="sm">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        <Input
          label="Question"
          autoFocus
          maxLength={300}
          placeholder="Ask something..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Options</p>
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <Input
                placeholder={`Option ${idx + 1}`}
                maxLength={120}
                value={opt}
                onChange={(e) => {
                  const next = [...options];
                  next[idx] = e.target.value;
                  setOptions(next);
                }}
                wrapperClassName="flex-1"
              />
              {options.length > 2 && (
                <button
                  type="button"
                  onClick={() => removeOption(idx)}
                  aria-label="Remove option"
                  className="rounded-lg p-2 text-muted hover:bg-elevated hover:text-danger"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
          {options.length < 10 && (
            <Button type="button" size="sm" variant="ghost" startIcon={<Plus size={15} />} onClick={addOption}>
              Add option
            </Button>
          )}
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={allowMultiple}
            onChange={(e) => setAllowMultiple(e.target.checked)}
            className="h-4 w-4 rounded border-line text-accent"
          />
          Allow multiple answers
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting} startIcon={<BarChart3 size={16} />}>
            Send poll
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default PollModal;
