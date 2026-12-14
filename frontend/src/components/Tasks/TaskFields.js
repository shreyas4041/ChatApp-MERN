import React from "react";
import { useTranslation } from "../../i18n";

const control =
  "h-9 w-full min-w-0 rounded-xl bg-surface px-2.5 text-xs text-ink outline-none ring-1 ring-line focus:ring-2 focus:ring-accent/40";

/** Who a task is for and when it is due. */
const TaskFields = ({ members = [], value, onChange }) => {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <label className="flex items-center gap-2 text-[11px] text-muted">
        <span className="w-16 shrink-0">{t("tasks.assignee")}</span>
        <select
          value={value.assigneeId}
          onChange={(e) => onChange({ ...value, assigneeId: e.target.value })}
          className={control}
        >
          <option value="">{t("tasks.unassigned")}</option>
          {members.map((m) => (
            <option key={m._id} value={m._id}>
              {m.username}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-[11px] text-muted">
        <span className="w-16 shrink-0">{t("tasks.due")}</span>
        <input
          type="datetime-local"
          value={value.due}
          onChange={(e) => onChange({ ...value, due: e.target.value })}
          className={control}
        />
      </label>
    </div>
  );
};

export default TaskFields;
