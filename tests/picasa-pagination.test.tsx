import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PicasaPaginationBar } from '../src/features/gallery/PicasaPaginationBar';
import {
  DEFAULT_BROWSER_URL_STATE,
  parseBrowserSearch,
  serializeBrowserSearch,
} from '../src/hooks/useBrowserUrlState';
import type { PicasaPagination } from '../src/api/client';

describe('Google Picasa Pagination & URL Sync', () => {
  it('renders numbered page buttons with ellipses and notifies page & per_page changes', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const onPerPageChange = vi.fn();

    const pagination: PicasaPagination = {
      page: 6,
      per_page: 48,
      total_items: 650,
      total_folders: 2,
      total_objects: 648,
      total_pages: 14,
      has_prev: true,
      has_next: true,
      mode: 'indexed',
      truncated: false,
      pages: [1, null, 4, 5, 6, 7, 8, null, 14],
    };

    render(
      <PicasaPaginationBar
        pagination={pagination}
        itemsCount={48}
        onPageChange={onPageChange}
        onPerPageChange={onPerPageChange}
      />,
    );

    expect(screen.getByText(/Showing 241–288 of 650 items/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '6' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByText('…')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: '8' }));
    expect(onPageChange).toHaveBeenCalledWith(8);

    await user.click(screen.getByRole('button', { name: /Prev/i }));
    expect(onPageChange).toHaveBeenCalledWith(5);

    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(onPageChange).toHaveBeenCalledWith(7);

    // Changing per_page invokes onPerPageChange with newly selected size
    await user.selectOptions(screen.getByLabelText('Items per page'), '96');
    expect(onPerPageChange).toHaveBeenCalledWith(96);

    // Jump to page form clamps and navigates
    const jumpInput = screen.getByLabelText('Jump to page');
    fireEvent.change(jumpInput, { target: { value: '12' } });
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(onPageChange).toHaveBeenCalledWith(12);
  });

  it('displays 50,000+ bookmarked indicator when mode is bookmarked', () => {
    const pagination: PicasaPagination = {
      page: 2,
      per_page: 48,
      total_items: null,
      total_pages: 3,
      has_prev: true,
      has_next: true,
      mode: 'bookmarked',
      truncated: true,
      pages: [1, 2, 3],
    };

    render(
      <PicasaPaginationBar
        pagination={pagination}
        itemsCount={48}
        onPageChange={vi.fn()}
        onPerPageChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/Showing 49–96 of 50,000\+ \(bookmarked\)/i)).toBeInTheDocument();
  });

  it('round-trips URL search parameters cleanly for Picasa state and Lightbox item', () => {
    const state = {
      ...DEFAULT_BROWSER_URL_STATE,
      profile: 'prod-s3',
      bucket: 'photos',
      prefix: '2026/summer/',
      page: 3,
      per_page: 96,
      sort: 'last_modified' as const,
      order: 'desc' as const,
      search: 'sunset',
      media_type: 'image' as const,
      view: 'list' as const,
      item: '2026/summer/img001.jpg',
    };

    const query = serializeBrowserSearch(state);
    const parsed = parseBrowserSearch(query);
    expect(parsed).toEqual(state);

    // Defaults remain concise
    expect(serializeBrowserSearch(DEFAULT_BROWSER_URL_STATE)).toBe('');
    expect(parseBrowserSearch('?page=0&per_page=999')).toMatchObject({
      page: 1,
      per_page: 48,
    });
  });
});
