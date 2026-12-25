import { useEffect, useState } from "react";
import type { PageInfo } from "../components/Pagination";

/**
 * Pages a list that's already loaded in full. `resetKey` is whatever filters
 * it: when that changes, the list goes back to page 1.
 */
export function usePaged<T>(items: T[], limit: number, resetKey = "") {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);

  const pages = Math.max(1, Math.ceil(items.length / limit));
  // Deleting the last item on the last page steps back by itself.
  const current = Math.min(page, pages);
  const pagination: PageInfo = { page: current, pages, total: items.length, limit };
  return { rows: items.slice((current - 1) * limit, current * limit), pagination, setPage };
}
