import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PicasaGalleryGrid } from '../src/features/gallery/PicasaGalleryGrid';
import { PicasaZoomSlider } from '../src/features/gallery/PicasaZoomSlider';
import {
  DEFAULT_CARD_WIDTH,
  MAX_CARD_WIDTH,
  MIN_CARD_WIDTH,
  cardWidthToThumbSize,
} from '../src/features/gallery/zoom';
import type { NavItem } from '../src/api/client';
import type { ObjectActionGates } from '../src/features/gallery/MediaCard';

const ALLOWED_GATE = {
  status: 'allowed' as const,
  source: 'probe',
  reason: 'Allowed',
  isDenied: false,
  tooltip: 'Allowed',
};

const ALL_GATES: ObjectActionGates = {
  read: ALLOWED_GATE,
  write: ALLOWED_GATE,
  copy: ALLOWED_GATE,
  move: ALLOWED_GATE,
  delete: ALLOWED_GATE,
  readTags: ALLOWED_GATE,
  writeTags: ALLOWED_GATE,
  presignGet: ALLOWED_GATE,
};

function GalleryZoomHarness() {
  const [width, setWidth] = useState(DEFAULT_CARD_WIDTH);
  const item: NavItem = {
    kind: 'object',
    key: 'trip/beach.jpg',
    name: 'beach.jpg',
    size: 120_000,
    media_kind: 'image',
  };

  return (
    <div>
      <PicasaZoomSlider value={width} onChange={setWidth} />
      <PicasaGalleryGrid
        profileId="demo"
        bucket="photos"
        items={[item]}
        cardWidth={width}
        selectedKeys={new Set()}
        gates={ALL_GATES}
        onToggleSelect={vi.fn()}
        onOpenFolder={vi.fn()}
        onDeletePrefix={vi.fn()}
        onOpenPreview={vi.fn()}
        onOpenTags={vi.fn()}
        onOpenCopy={vi.fn()}
        onOpenMove={vi.fn()}
        onOpenPresign={vi.fn()}
        onOpenDelete={vi.fn()}
      />
    </div>
  );
}

describe('Picasa Thumbnail Zoom Slider', () => {
  it('maps slider bounds strictly to sm, md, and lg buckets', () => {
    expect(MIN_CARD_WIDTH).toBe(120);
    expect(MAX_CARD_WIDTH).toBe(360);
    expect(cardWidthToThumbSize(120)).toBe('sm');
    expect(cardWidthToThumbSize(190)).toBe('sm');
    expect(cardWidthToThumbSize(191)).toBe('md');
    expect(cardWidthToThumbSize(310)).toBe('md');
    expect(cardWidthToThumbSize(311)).toBe('lg');
    expect(cardWidthToThumbSize(360)).toBe('lg');
  });

  it('preserves thumbnail URL across intra-bucket drags and updates at threshold boundaries', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <GalleryZoomHarness />
      </QueryClientProvider>,
    );

    const slider = screen.getByLabelText('Thumbnail zoom size');
    const img = screen.getByRole('img', { name: 'beach.jpg' });
    const badge = screen.getByTestId('zoom-bucket-badge');

    // Initial DEFAULT_CARD_WIDTH = 220 -> md
    expect(badge).toHaveTextContent('220px · MD');
    const initialSrc = img.getAttribute('src') ?? '';
    expect(initialSrc).toContain('size=md');

    // Small drag within md bucket (220 -> 260) keeps identical DOM element & thumbnail URL
    fireEvent.change(slider, { target: { value: '260' } });
    expect(badge).toHaveTextContent('260px · MD');
    expect(screen.getByRole('img', { name: 'beach.jpg' })).toBe(img);
    expect(screen.getByRole('img', { name: 'beach.jpg' }).getAttribute('src')).toBe(initialSrc);

    // Dragging into lg bucket (> 310) switches to size=lg
    fireEvent.change(slider, { target: { value: '330' } });
    expect(badge).toHaveTextContent('330px · LG');
    expect(screen.getByRole('img', { name: 'beach.jpg' }).getAttribute('src')).toContain(
      'size=lg',
    );

    // Dragging into sm bucket (<= 190) switches to size=sm
    fireEvent.change(slider, { target: { value: '160' } });
    expect(badge).toHaveTextContent('160px · SM');
    expect(screen.getByRole('img', { name: 'beach.jpg' }).getAttribute('src')).toContain(
      'size=sm',
    );
  });
});
