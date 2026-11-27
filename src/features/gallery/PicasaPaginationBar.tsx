import { useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PicasaPagination } from '../../api/client';
import { formatNumber } from '../../components/format';

interface PicasaPaginationBarProps {
  pagination: PicasaPagination;
  itemsCount: number;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
}

const PER_PAGE_OPTIONS = [24, 48, 96, 192] as const;

export function PicasaPaginationBar({
  pagination,
  itemsCount,
  onPageChange,
  onPerPageChange,
}: PicasaPaginationBarProps) {
  const [jumpInput, setJumpInput] = useState(String(pagination.page));

  const startIdx = itemsCount === 0 ? 0 : (pagination.page - 1) * pagination.per_page + 1;
  const endIdx = itemsCount === 0 ? 0 : startIdx + itemsCount - 1;

  const summaryText =
    itemsCount === 0
      ? pagination.total_items === 0
        ? 'Showing 0 items'
        : `Page ${pagination.page} (empty)`
      : pagination.mode === 'bookmarked' || pagination.total_items == null
        ? `Showing ${formatNumber(startIdx)}–${formatNumber(endIdx)} of 50,000+ (bookmarked)`
        : `Showing ${formatNumber(startIdx)}–${formatNumber(endIdx)} of ${formatNumber(pagination.total_items)} items`;

  const handleJump = (e: FormEvent) => {
    e.preventDefault();
    const target = Number.parseInt(jumpInput, 10);
    if (!Number.isFinite(target) || target < 1) return;
    const clamped =
      pagination.mode === 'indexed'
        ? Math.min(target, Math.max(1, pagination.total_pages))
        : target;
    onPageChange(clamped);
  };

  return (
    <nav
      aria-label="Picasa pagination"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs shadow-2xs dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-medium text-slate-600 dark:text-slate-300">
          {summaryText}
        </span>

        <label className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
          <span>Per page</span>
          <select
            aria-label="Items per page"
            value={pagination.per_page}
            onChange={(e) => onPerPageChange(Number.parseInt(e.target.value, 10))}
            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {PER_PAGE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          disabled={!pagination.has_prev}
          onClick={() => onPageChange(Math.max(1, pagination.page - 1))}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>

        {pagination.pages.map((p, idx) =>
          p === null ? (
            <span
              key={`ellipsis-${idx}`}
              aria-hidden="true"
              className="px-1.5 text-slate-400 select-none"
            >
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              aria-current={p === pagination.page ? 'page' : undefined}
              onClick={() => {
                setJumpInput(String(p));
                onPageChange(p);
              }}
              className={`min-w-7 rounded-md px-2 py-1 font-medium transition-colors ${
                p === pagination.page
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {p}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={!pagination.has_next}
          onClick={() => onPageChange(pagination.page + 1)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        <form onSubmit={handleJump} className="ml-2 inline-flex items-center gap-1">
          <label htmlFor="jump-page-input" className="sr-only">
            Jump to page
          </label>
          <input
            id="jump-page-input"
            aria-label="Jump to page"
            type="number"
            min={1}
            max={pagination.mode === 'indexed' ? Math.max(1, pagination.total_pages) : undefined}
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            className="w-14 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded-md border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Go
          </button>
        </form>
      </div>
    </nav>
  );
}
