import { useCallback, useEffect, useState } from 'react';
import type { MediaFilter, SortField, SortOrder } from '../api/client';

export type ViewMode = 'gallery' | 'list';

export interface BrowserUrlState {
  profile: string;
  bucket: string;
  prefix: string;
  page: number;
  per_page: number;
  sort: SortField;
  order: SortOrder;
  search: string;
  media_type: MediaFilter;
  view: ViewMode;
  item: string;
}

export const DEFAULT_BROWSER_URL_STATE: BrowserUrlState = {
  profile: '',
  bucket: '',
  prefix: '',
  page: 1,
  per_page: 48,
  sort: 'name',
  order: 'asc',
  search: '',
  media_type: 'all',
  view: 'gallery',
  item: '',
};

const VALID_SORTS = new Set<SortField>(['name', 'size', 'last_modified', 'type']);
const VALID_ORDERS = new Set<SortOrder>(['asc', 'desc']);
const VALID_MEDIA = new Set<MediaFilter>(['all', 'image', 'video', 'audio', 'other']);
const VALID_PER_PAGE = new Set<number>([24, 48, 96, 192]);

export interface BrowserUrlDefaults {
  view?: ViewMode;
  per_page?: number;
}

/**
 * Parses URL search parameters into validated workspace & Picasa gallery state.
 */
export function parseBrowserSearch(
  searchStr: string,
  defaults?: BrowserUrlDefaults,
): BrowserUrlState {
  const params = new URLSearchParams(searchStr);

  const rawPage = Number.parseInt(params.get('page') ?? '', 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const fallbackPerPage =
    defaults?.per_page && VALID_PER_PAGE.has(defaults.per_page)
      ? defaults.per_page
      : 48;
  const rawPerPageStr = params.get('per_page');
  const rawPerPage = rawPerPageStr !== null ? Number.parseInt(rawPerPageStr, 10) : Number.NaN;
  const per_page =
    rawPerPageStr === null
      ? fallbackPerPage
      : VALID_PER_PAGE.has(rawPerPage)
        ? rawPerPage
        : rawPerPage >= 1 && rawPerPage <= 500
          ? rawPerPage
          : fallbackPerPage;

  const rawSort = params.get('sort') as SortField | null;
  const sort: SortField = rawSort && VALID_SORTS.has(rawSort) ? rawSort : 'name';

  const rawOrder = params.get('order') as SortOrder | null;
  const order: SortOrder = rawOrder && VALID_ORDERS.has(rawOrder) ? rawOrder : 'asc';

  const rawMedia = params.get('media_type') as MediaFilter | null;
  const media_type: MediaFilter = rawMedia && VALID_MEDIA.has(rawMedia) ? rawMedia : 'all';

  const rawView = params.get('view');
  const view: ViewMode =
    rawView === 'list' || rawView === 'gallery'
      ? rawView
      : defaults?.view === 'list'
        ? 'list'
        : 'gallery';

  return {
    profile: params.get('profile') ?? '',
    bucket: params.get('bucket') ?? '',
    prefix: params.get('prefix') ?? '',
    page,
    per_page,
    sort,
    order,
    search: params.get('search') ?? '',
    media_type,
    view,
    item: params.get('item') ?? '',
  };
}

/**
 * Serializes workspace & gallery state concisely to URL query parameters.
 */
export function serializeBrowserSearch(state: BrowserUrlState): string {
  const params = new URLSearchParams();
  if (state.profile) params.set('profile', state.profile);
  if (state.bucket) params.set('bucket', state.bucket);
  if (state.prefix) params.set('prefix', state.prefix);
  if (state.page !== 1) params.set('page', String(state.page));
  if (state.per_page !== 48) params.set('per_page', String(state.per_page));
  if (state.sort !== 'name') params.set('sort', state.sort);
  if (state.order !== 'asc') params.set('order', state.order);
  if (state.search.trim()) params.set('search', state.search);
  if (state.media_type !== 'all') params.set('media_type', state.media_type);
  if (state.view !== 'gallery') params.set('view', state.view);
  if (state.item) params.set('item', state.item);

  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}

export function useBrowserUrlState(defaults?: BrowserUrlDefaults) {
  const [urlState, setUrlState] = useState<BrowserUrlState>(() =>
    parseBrowserSearch(window.location.search, defaults),
  );

  useEffect(() => {
    const onPopState = () => {
      setUrlState(parseBrowserSearch(window.location.search, defaults));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [defaults]);

  const updateUrlState = useCallback(
    (
      patch:
        | Partial<BrowserUrlState>
        | ((prev: BrowserUrlState) => BrowserUrlState),
      options?: { replace?: boolean },
    ) => {
      setUrlState((prev) => {
        const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
        const nextSearch = serializeBrowserSearch(next);
        const currentSearch = window.location.search;
        if (nextSearch !== currentSearch) {
          const targetUrl = `${window.location.pathname}${nextSearch}`;
          if (options?.replace) {
            window.history.replaceState(null, '', targetUrl);
          } else {
            window.history.pushState(null, '', targetUrl);
          }
        }
        return next;
      });
    },
    [],
  );

  return [urlState, updateUrlState] as const;
}
