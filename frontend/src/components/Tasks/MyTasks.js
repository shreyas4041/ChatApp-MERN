import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import api from "../../api";
import { updateConversationTask } from "../../redux/actions/chatActions";
import { goToMessage } from "../../redux/actions/threadActions";
import { attempt } from "../../redux/actions/request";
import { formatDue, isOverdue } from "../../utils/tasks";
import { useTranslation } from "../../i18n";
import { EmptyState, Spinner, cn } from "../ui";

/** Your tasks from every chat. */
const MyTasks = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [tasks, setTasks] = useState(null);
  const [showDone, setShowDone] = useState(false);

  useEffect(() => {
    let alive = true;
    attempt(async () => (await api.get("/conversations/tasks/mine")).data).then(
      (data) => alive && setTasks(data || []),
    );
    return () => {
      alive = false;
    };
  }, []);

  const toggle = async (task) => {
    const done = !task.done;
    const saved = await dispatch(updateConversationTask(task.conversation._id, task._id, { done }));
    if (saved) setTasks((list) => list.map((x) => (x._id === task._id ? { ...x, done } : x)));
  };

  const placeOf = ({ conversation }) => {
    if (conversation.isSaved) return t("chat.savedMessages");
    return conversation.isChannel ? `#${conversation.name}` : conversation.name || "";
  };

  if (!tasks) {
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );
  }
  const doneCount = tasks.filter((x) => x.done).length;
  const shown = tasks.filter((x) => showDone || !x.done);

  return (
    <>
      {shown.length ? (
        <ul className="space-y-1">
          {shown.map((task) => (
            <li key={task._id} className="flex items-center gap-3 rounded-2xl p-3 hover:bg-elevated">
              <input
                type="checkbox"
                checked={task.done}
                onChange={() => toggle(task)}
                aria-label={t(task.done ? "tasks.markOpen" : "tasks.markDone", { task: task.text })}
                className="h-4 w-4 shrink-0 accent-[rgb(var(--accent))]"
              />
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => dispatch(goToMessage({ conversation: task.conversation._id }, navigate))}
              >
                <span className={cn("block break-words text-sm font-semibold", task.done ? "text-muted line-through" : "text-ink")}>
                  {task.text}
                </span>
                <span className={cn("block truncate text-xs", isOverdue(task) ? "font-semibold text-danger" : "text-muted")}>
                  {placeOf(task)}
                  {task.dueAt &&
                    ` · ${t(isOverdue(task) ? "tasks.overdue" : "tasks.dueAt", { date: formatDue(task.dueAt) })}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={t("tasks.emptyTitle")}>{t("tasks.emptyHint")}</EmptyState>
      )}
      {doneCount > 0 && (
        <button
          type="button"
          onClick={() => setShowDone((v) => !v)}
          className="mt-3 px-3 text-xs font-semibold text-accent hover:underline"
        >
          {showDone ? t("tasks.hideDone") : t("tasks.showDone", { count: doneCount })}
        </button>
      )}
    </>
  );
};

export default MyTasks;
