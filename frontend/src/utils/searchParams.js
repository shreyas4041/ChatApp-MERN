export const EMPTY_FILTERS = { type: "", sender: "", from: "", to: "" };
export const PAGE_SIZE = 40;

export const hasFilters = (filters) => Object.values(filters || {}).some(Boolean);

// Query string for the message search endpoints. Dates are whole local days.
export const searchParams = (q, filters = EMPTY_FILTERS, before = null) => {
  const params = {};
  if (q.trim()) params.q = q.trim();
  if (filters.type) params.type = filters.type;
  if (filters.sender) params.sender = filters.sender;
  if (filters.from) params.from = new Date(`${filters.from}T00:00:00`).toISOString();
  if (filters.to) params.to = new Date(`${filters.to}T23:59:59.999`).toISOString();
  if (before) params.before = before;
  return params;
};
