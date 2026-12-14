import React, { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import useMessageSearch from "../../../hooks/useMessageSearch";
import { EMPTY_FILTERS, hasFilters } from "../../../utils/searchParams";
import { snippetOf } from "../../../utils/chat";
import { useTranslation } from "../../../i18n";
import { IconButton } from "../../ui";
import SearchFilters from "../SearchFilters";

/** Searches the whole history of the open chat. */
const ChatSearchPanel = ({ conversation, onClose, onJump }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const { results, loading, hasMore, loadMore, active } = useMessageSearch(
    `/conversations/${conversation._id}/messages/search`,
    query,
    filters,
  );

  return (
    <div className="px-3 pb-2 sm:px-5">
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onClose()}
            placeholder={t("search.placeholder")}
            aria-label={t("search.label")}
            className="h-10 w-full rounded-xl bg-elevated px-4 pr-9 text-sm text-ink outline-none placeholder:text-faint"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t("search.close")}
            className="absolute right-2.5 top-2.5 text-muted hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
        <IconButton
          label={t("search.filters")}
          active={showFilters || hasFilters(filters)}
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontal size={18} />
        </IconButton>
      </div>
      {showFilters && (
        <div className="mt-2">
          <SearchFilters value={filters} onChange={setFilters} members={conversation.members} />
        </div>
      )}
      {active && (
        <div className="mt-2 max-h-52 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-soft">
          {results.map((m) => (
            <button
              key={m._id}
              type="button"
              onClick={() => onJump(m._id)}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs hover:bg-elevated"
            >
              <span className="min-w-0 flex-1 truncate text-ink">
                <strong className="text-accent">@{m.sender?.username}: </strong>
                {snippetOf(m)}
              </span>
              <span className="shrink-0 text-[11px] text-muted">
                {new Date(m.timestamp || m.createdAt).toLocaleDateString()}
              </span>
            </button>
          ))}
          {loading ? (
            <p className="px-3 py-2 text-xs text-muted">{t("search.searching")}</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted">{t("search.noResults")}</p>
          ) : (
            hasMore && (
              <button
                type="button"
                onClick={loadMore}
                className="w-full rounded-xl px-3 py-2 text-center text-xs font-semibold text-accent hover:bg-elevated"
              >
                {t("search.loadMore")}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
};

export default ChatSearchPanel;
