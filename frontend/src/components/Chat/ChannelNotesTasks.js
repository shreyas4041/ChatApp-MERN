import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { Bell, CheckSquare, Plus, StickyNote, Trash2 } from "lucide-react";
import {
  addConversationTask,
  deleteConversationTask,
  updateConversationNotes,
  updateConversationTask,
  updateNotificationLevel,
} from "../../redux/actions/chatActions";
import { Button, IconButton, Input, Textarea } from "../ui";

/** Persistent shared notes and checklist tasks for a group or channel. */
export const ChannelNotesTasks = ({ conversation }) => {
  const dispatch = useDispatch();
  const [notes, setNotes] = useState(conversation.notes || "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [taskText, setTaskText] = useState("");
  const [addingTask, setAddingTask] = useState(false);

  useEffect(() => {
    setNotes(conversation.notes || "");
  }, [conversation._id, conversation.notes]);

  const saveNotes = async () => {
    setSavingNotes(true);
    const updated = await dispatch(updateConversationNotes(conversation._id, notes));
    if (updated) toast.success("Notes saved");
    setSavingNotes(false);
  };

  const addTask = async (e) => {
    e.preventDefault();
    if (!taskText.trim()) return;
    setAddingTask(true);
    const updated = await dispatch(addConversationTask(conversation._id, taskText.trim()));
    if (updated) setTaskText("");
    setAddingTask(false);
  };

  const toggleTask = (task) =>
    dispatch(updateConversationTask(conversation._id, task._id, { done: !task.done }));

  const removeTask = (taskId) => dispatch(deleteConversationTask(conversation._id, taskId));

  const tasks = conversation.tasks || [];
  const notesDirty = notes !== (conversation.notes || "");

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
          <StickyNote size={13} /> Shared notes
        </p>
        <Textarea
          aria-label="Shared notes"
          rows={4}
          maxLength={8000}
          placeholder="Pin team decisions, links, or agenda notes..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {notesDirty && (
          <Button size="sm" className="mt-2" loading={savingNotes} onClick={saveNotes}>
            Save notes
          </Button>
        )}
      </div>

      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
          <CheckSquare size={13} /> Shared checklist ({tasks.filter((t) => t.done).length}/{tasks.length})
        </p>
        <ul className="mb-2 space-y-1">
          {tasks.map((task) => (
            <li
              key={task._id}
              className="flex items-center gap-2 rounded-xl bg-elevated px-2.5 py-1.5 text-sm"
            >
              <input
                type="checkbox"
                checked={Boolean(task.done)}
                onChange={() => toggleTask(task)}
                aria-label={`Mark ${task.text} ${task.done ? "incomplete" : "complete"}`}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span className={`min-w-0 flex-1 break-words ${task.done ? "text-muted line-through" : "text-ink"}`}>
                {task.text}
              </span>
              <IconButton size="sm" label={`Remove task ${task.text}`} onClick={() => removeTask(task._id)}>
                <Trash2 size={14} />
              </IconButton>
            </li>
          ))}
        </ul>
        <form onSubmit={addTask} className="flex gap-2">
          <Input
            aria-label="New checklist item"
            placeholder="Add action item..."
            maxLength={300}
            wrapperClassName="flex-1"
            className="!h-9 text-sm"
            value={taskText}
            onChange={(e) => setTaskText(e.target.value)}
          />
          <Button size="sm" type="submit" variant="soft" loading={addingTask} disabled={!taskText.trim()}>
            <Plus size={15} />
          </Button>
        </form>
      </div>
    </div>
  );
};

/** Per-conversation notification level and custom keyword alerts. */
export const ChannelNotificationsForm = ({ conversation }) => {
  const dispatch = useDispatch();
  const [level, setLevel] = useState(conversation.notificationLevel || "all");
  const [keywords, setKeywords] = useState((conversation.keywordAlerts || []).join(", "));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLevel(conversation.notificationLevel || "all");
    setKeywords((conversation.keywordAlerts || []).join(", "));
  }, [conversation._id, conversation.notificationLevel, conversation.keywordAlerts]);

  const save = async () => {
    setSaving(true);
    const keywordAlerts = keywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);
    const updated = await dispatch(
      updateNotificationLevel(conversation._id, { notificationLevel: level, keywordAlerts }),
    );
    if (updated) toast.success("Notification preferences saved");
    setSaving(false);
  };

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
        <Bell size={13} /> Notification level
      </p>
      <div className="space-y-1.5">
        {[
          ["all", "All messages"],
          ["mentions", "@Mentions & keyword alerts"],
          ["muted", "Muted"],
        ].map(([value, label]) => (
          <label
            key={value}
            className="flex cursor-pointer items-center gap-2 rounded-xl bg-elevated px-3 py-2 text-sm text-ink"
          >
            <input
              type="radio"
              name={`notify-${conversation._id}`}
              checked={level === value}
              onChange={() => setLevel(value)}
              className="accent-[var(--accent)]"
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <Input
        label="Keyword alerts (comma-separated)"
        placeholder="e.g. deploy, incident, release"
        value={keywords}
        onChange={(e) => setKeywords(e.target.value)}
      />
      <Button size="sm" loading={saving} onClick={save}>
        Save notification settings
      </Button>
    </div>
  );
};
