import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api";
import { PAGE_SIZE, hasFilters, searchParams } from "../utils/searchParams";

/** Debounced message search with filters and "load more". */
export default function useMessageSearch(url, query, filters) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const requestRef = useRef(0); // answers to older searches are ignored
  const active = Boolean(url && (query.trim() || hasFilters(filters)));
  const { type, sender, from, to } = filters;

  const run = useCallback(
    async (before) => {
      const request = (requestRef.current += 1);
      setLoading(true);
      let page = [];
      try {
        const res = await api.get(url, { params: searchParams(query, { type, sender, from, to }, before) });
        page = res.data || [];
      } catch {
        page = [];
      }
      if (request !== requestRef.current) return;
      setResults((list) => (before ? [...list, ...page] : page));
      setHasMore(page.length === PAGE_SIZE);
      setLoading(false);
    },
    [url, query, type, sender, from, to],
  );

  useEffect(() => {
    requestRef.current += 1;
    setResults([]);
    setHasMore(false);
    if (!active) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(() => run(null), 250);
    return () => clearTimeout(timer);
  }, [active, run]);

  const loadMore = () => {
    const last = results[results.length - 1];
    if (last && !loading) run(last.timestamp);
  };

  return { results, loading, hasMore, loadMore, active };
}
