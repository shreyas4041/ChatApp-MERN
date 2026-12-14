import React, { useState } from "react";
import { BarChart3, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "../../i18n";
import { Alert, Button, Input, Modal, Select } from "../ui";

const CLOSE_AFTER = [
  [0, "poll.never"],
  [1, "poll.after1h"],
  [24, "poll.after1d"],
  [72, "poll.after3d"],
  [168, "poll.after7d"],
];

const Check = ({ checked, onChange, children }) => (
  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 rounded border-line text-accent"
    />
    {children}
  </label>
);

const PollModal = ({ open, onClose, onSubmit }) => {
  const { t } = useTranslation();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [hours, setHours] = useState(0);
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
    if (!q) return setError(t("poll.needQuestion"));
    if (clean.length < 2) return setError(t("poll.needOptions"));
    setSubmitting(true);
    setError("");
    try {
      await onSubmit({
        question: q,
        options: clean,
        allowMultiple,
        anonymous,
        ...(hours && { closesAt: new Date(Date.now() + hours * 3600 * 1000).toISOString() }),
      });
      setQuestion("");
      setOptions(["", ""]);
      setAllowMultiple(false);
      setAnonymous(false);
      setHours(0);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || t("poll.failed"));
    } finally {
      setSubmitting(false);
    }
    return undefined;
  };

  return (
    <Modal open={open} onClose={onClose} title={t("poll.create")} size="sm">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        <Input
          id="poll-question"
          label={t("poll.question")}
          autoFocus
          maxLength={300}
          placeholder={t("poll.questionPlaceholder")}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t("poll.options")}</p>
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <Input
                placeholder={t("poll.option", { number: idx + 1 })}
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
                  aria-label={t("poll.removeOption")}
                  className="rounded-lg p-2 text-muted hover:bg-elevated hover:text-danger"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
          {options.length < 10 && (
            <Button type="button" size="sm" variant="ghost" startIcon={<Plus size={15} />} onClick={addOption}>
              {t("poll.addOption")}
            </Button>
          )}
        </div>
        <Check checked={allowMultiple} onChange={setAllowMultiple}>
          {t("poll.multiple")}
        </Check>
        <Check checked={anonymous} onChange={setAnonymous}>
          {t("poll.anonymous")}
        </Check>
        <Select id="poll-close" label={t("poll.closeAfter")} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {CLOSE_AFTER.map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </Select>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" loading={submitting} startIcon={<BarChart3 size={16} />}>
            {t("poll.send")}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default PollModal;
