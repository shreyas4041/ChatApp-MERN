import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { Bell, CheckSquare, Pencil, Plus, StickyNote, Trash2 } from "lucide-react";
import {
  addConversationTask,
  deleteConversationTask,
  updateConversationNotes,
  updateConversationTask,
  updateNotificationLevel,
} from "../../redux/actions/chatActions";
import { formatDue, fromLocalInput, isOverdue, toLocalInput } from "../../utils/tasks";
import { useTranslation } from "../../i18n";
import { Button, IconButton, Input, Textarea, cn } from "../ui";
import TaskFields from "../Tasks/TaskFields";

const EMPTY_DETAILS = { assigneeId: "", due: "" };

const detailsOf = (task) => ({
  assigneeId: task.assignee?._id || task.assignee || "",
  due: toLocalInput(task.dueAt),
});

const toRequest = ({ assigneeId, due }) => ({ assigneeId: assigneeId || null, dueAt: fromLocalInput(due) });

const TaskRow = ({ conversation, task }) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [draft, setDraft] = useState(null); // null = not editing
  const assigneeId = task.assignee?._id || task.assignee;
  const assignee =
    task.assignee?.username || (conversation.members || []).find((m) => m._id === assigneeId)?.username;

  const save = async () => {
    const saved = await dispatch(updateConversationTask(conversation._id, task._id, toRequest(draft)));
    if (saved) setDraft(null);
  };

  return (
    <li className="rounded-xl bg-elevated px-2.5 py-1.5 text-sm">
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={Boolean(task.done)}
          onChange={() => dispatch(updateConversationTask(conversation._id, task._id, { done: !task.done }))}
          aria-label={t(task.done ? "tasks.markOpen" : "tasks.markDone", { task: task.text })}
          className="h-4 w-4 accent-[rgb(var(--accent))]"
        />
        <span className="min-w-0 flex-1">
          <span className={cn("block break-words", task.done ? "text-muted line-through" : "text-ink")}>
            {task.text}
          </span>
          {(assignee || task.dueAt) && (
            <span className={cn("block text-[11px]", isOverdue(task) ? "font-semibold text-danger" : "text-muted")}>
              {assignee && `@${assignee}`}
              {assignee && task.dueAt && " · "}
              {task.dueAt && t(isOverdue(task) ? "tasks.overdue" : "tasks.dueAt", { date: formatDue(task.dueAt) })}
            </span>
          )}
        </span>
        <IconButton
          size="sm"
          label={t("tasks.edit", { task: task.text })}
          active={Boolean(draft)}
          onClick={() => setDraft(draft ? null : detailsOf(task))}
        >
          <Pencil size={13} />
        </IconButton>
        <IconButton
          size="sm"
          label={t("tasks.remove", { task: task.text })}
          onClick={() => dispatch(deleteConversationTask(conversation._id, task._id))}
        >
          <Trash2 size={14} />
        </IconButton>
      </div>
      {draft && (
        <div className="mt-2 space-y-1.5 pb-1">
          <TaskFields members={conversation.members} value={draft} onChange={setDraft} />
          <Button size="sm" onClick={save}>
            {t("tasks.save")}
          </Button>
        </div>
      )}
    </li>
  );
};

/** Persistent shared notes and checklist tasks for a chat. */
export const ChannelNotesTasks = ({ conversation }) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [notes, setNotes] = useState(conversation.notes || "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [taskText, setTaskText] = useState("");
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [addingTask, setAddingTask] = useState(false);

  useEffect(() => {
    setNotes(conversation.notes || "");
  }, [conversation._id, conversation.notes]);

  useEffect(() => {
    setTaskText("");
    setDetails(EMPTY_DETAILS);
  }, [conversation._id]);

  const saveNotes = async () => {
    setSavingNotes(true);
    const updated = await dispatch(updateConversationNotes(conversation._id, notes));
    if (updated) toast.success(t("tasks.notesSaved"));
    setSavingNotes(false);
  };

  const addTask = async (e) => {
    e.preventDefault();
    if (!taskText.trim()) return;
    setAddingTask(true);
    const updated = await dispatch(
      addConversationTask(conversation._id, taskText.trim(), toRequest(details)),
    );
    if (updated) {
      setTaskText("");
      setDetails(EMPTY_DETAILS);
    }
    setAddingTask(false);
  };

  const tasks = conversation.tasks || [];
  const notesDirty = notes !== (conversation.notes || "");

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
          <StickyNote size={13} /> {t("tasks.sharedNotes")}
        </p>
        <Textarea
          aria-label={t("tasks.sharedNotes")}
          rows={4}
          maxLength={8000}
          placeholder={t("tasks.notesPlaceholder")}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {notesDirty && (
          <Button size="sm" className="mt-2" loading={savingNotes} onClick={saveNotes}>
            {t("tasks.saveNotes")}
          </Button>
        )}
      </div>

      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
          <CheckSquare size={13} />{" "}
          {t("tasks.checklist", { done: tasks.filter((x) => x.done).length, total: tasks.length })}
        </p>
        <ul className="mb-2 space-y-1">
          {tasks.map((task) => (
            <TaskRow key={task._id} conversation={conversation} task={task} />
          ))}
        </ul>
        <form onSubmit={addTask} className="space-y-1.5">
          <div className="flex gap-2">
            <Input
              aria-label={t("tasks.newItem")}
              placeholder={t("tasks.placeholder")}
              maxLength={240}
              wrapperClassName="flex-1"
              className="!h-9 text-sm"
              value={taskText}
              onChange={(e) => setTaskText(e.target.value)}
            />
            <Button size="sm" type="submit" variant="soft" loading={addingTask} disabled={!taskText.trim()} aria-label={t("tasks.add")}>
              <Plus size={15} />
            </Button>
          </div>
          {/* Assignee and due date appear once there is something to assign. */}
          {taskText.trim() && <TaskFields members={conversation.members} value={details} onChange={setDetails} />}
        </form>
      </div>
    </div>
  );
};

const LEVELS = [
  ["all", "notify.all"],
  ["mentions", "notify.mentions"],
  ["muted", "notify.muted"],
];

/** Per-conversation notification level and custom keyword alerts. */
export const ChannelNotificationsForm = ({ conversation }) => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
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
    if (updated) toast.success(t("notify.saved"));
    setSaving(false);
  };

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
        <Bell size={13} /> {t("notify.title")}
      </p>
      <div className="space-y-1.5">
        {LEVELS.map(([value, label]) => (
          <label
            key={value}
            className="flex cursor-pointer items-center gap-2 rounded-xl bg-elevated px-3 py-2 text-sm text-ink"
          >
            <input
              type="radio"
              name={`notify-${conversation._id}`}
              checked={level === value}
              onChange={() => setLevel(value)}
              className="accent-[rgb(var(--accent))]"
            />
            <span>{t(label)}</span>
          </label>
        ))}
      </div>
      <Input
        label={t("notify.keywords")}
        placeholder={t("notify.keywordsPlaceholder")}
        value={keywords}
        onChange={(e) => setKeywords(e.target.value)}
      />
      <Button size="sm" loading={saving} onClick={save}>
        {t("notify.save")}
      </Button>
    </div>
  );
};
