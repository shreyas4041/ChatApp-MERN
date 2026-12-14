import React from "react";
import { useTranslation } from "../../i18n";
import { EMPTY_FILTERS, hasFilters } from "../../utils/searchParams";

const control =
  "h-9 min-w-0 rounded-xl bg-elevated px-2.5 text-xs text-ink outline-none focus:ring-2 focus:ring-accent/30";

const TYPES = [
  ["image", "search.images"],
  ["video", "search.videos"],
  ["audio", "search.audio"],
  ["file", "search.files"],
  ["link", "search.links"],
];

/** Type, date range and (when `members` is given) sender. */
const SearchFilters = ({ value, onChange, members }) => {
  const { t } = useTranslation();
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  // Without a sender list this sits in the narrow sidebar: one control per row.
  const wide = members ? "" : "col-span-2";
  const dateRow = `flex items-center gap-1.5 text-[11px] text-muted ${wide}`;
  const dateName = members ? "shrink-0" : "w-14 shrink-0";

  return (
    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={t("search.filters")}>
      <select
        aria-label={t("search.type")}
        value={value.type}
        onChange={set("type")}
        className={`${control} ${wide}`}
      >
        <option value="">{t("search.anyType")}</option>
        {TYPES.map(([type, label]) => (
          <option key={type} value={type}>
            {t(label)}
          </option>
        ))}
      </select>
      {members && (
        <select aria-label={t("search.sender")} value={value.sender} onChange={set("sender")} className={control}>
          <option value="">{t("search.anyone")}</option>
          {members.map((m) => (
            <option key={m._id} value={m._id}>
              {m.username}
            </option>
          ))}
        </select>
      )}
      <label className={dateRow}>
        <span className={dateName}>{t("search.from")}</span>
        <input type="date" value={value.from} max={value.to || undefined} onChange={set("from")} className={`${control} flex-1`} />
      </label>
      <label className={dateRow}>
        <span className={dateName}>{t("search.to")}</span>
        <input type="date" value={value.to} min={value.from || undefined} onChange={set("to")} className={`${control} flex-1`} />
      </label>
      {hasFilters(value) && (
        <button
          type="button"
          onClick={() => onChange(EMPTY_FILTERS)}
          className="col-span-2 justify-self-start text-xs font-semibold text-accent hover:underline"
        >
          {t("search.clear")}
        </button>
      )}
    </div>
  );
};

export default SearchFilters;
