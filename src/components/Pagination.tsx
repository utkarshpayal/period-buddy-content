import { ChevronLeft, ChevronRight } from "lucide-react";

/** The `pagination` block the backend's buildPagination() returns. */
export type PageInfo = {
  page: number;
  pages: number;
  total?: number;
  limit?: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
};

/** 1 … 4 [5] 6 … 12: the ends, the current page and its neighbours. */
const pageNumbers = (page: number, pages: number) => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const near = [page - 1, page, page + 1].filter((n) => n > 1 && n < pages);
  const list: (number | null)[] = [1];
  if (near[0] > 2) list.push(null);
  list.push(...near);
  if (near[near.length - 1] < pages - 1) list.push(null);
  list.push(pages);
  return list;
};

/**
 * The one pager for every list: "1–20 of 42 users" and the page numbers. With
 * a single page only the count shows; with nothing in the list, nothing does.
 * For a list loaded in full, pair it with lib/usePaged.
 */
export function Pagination({
  pagination,
  onPageChange,
  disabled,
  itemLabel,
}: {
  pagination: PageInfo | null | undefined;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  /** Plural noun for the total, e.g. "coupons" → "1–20 of 42 coupons". */
  itemLabel?: string;
}) {
  if (!pagination || pagination.total === 0 || pagination.pages < 1) return null;
  const { page, pages, total, limit } = pagination;
  if (pages === 1 && total === undefined) return null;

  const noun = itemLabel ? ` ${total === 1 ? itemLabel.replace(/s$/, "") : itemLabel}` : "";
  const count =
    total === undefined
      ? `Page ${page} of ${pages}`
      : pages > 1 && limit
        ? `${(page - 1) * limit + 1}–${Math.min(page * limit, total)} of ${total}${noun}`
        : `${total}${noun}`;

  const go = (next: number) => {
    onPageChange(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <nav className="pager" aria-label="Pages">
      <span className="pager-count">{count}</span>
      {pages > 1 && (
        <div className="pager-buttons">
          <button type="button" aria-label="Previous page" disabled={disabled || page <= 1} onClick={() => go(page - 1)}>
            <ChevronLeft size={16} />
          </button>
          {pageNumbers(page, pages).map((n, i) =>
            n === null ? (
              <span key={`gap-${i}`} aria-hidden="true">…</span>
            ) : (
              <button
                key={n}
                type="button"
                aria-label={`Page ${n}`}
                aria-current={n === page ? "page" : undefined}
                disabled={disabled}
                onClick={() => n !== page && go(n)}
              >
                {n}
              </button>
            )
          )}
          <button type="button" aria-label="Next page" disabled={disabled || page >= pages} onClick={() => go(page + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </nav>
  );
}
