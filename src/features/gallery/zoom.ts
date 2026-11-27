import type { ThumbSize } from '../../api/client';

export const MIN_CARD_WIDTH = 120;
export const MAX_CARD_WIDTH = 360;
export const DEFAULT_CARD_WIDTH = 220;

/**
 * Clamps Picasa zoom card width cleanly inside `[120, 360]` px.
 */
export function clampCardWidth(widthPx: number): number {
  if (!Number.isFinite(widthPx)) return DEFAULT_CARD_WIDTH;
  return Math.min(MAX_CARD_WIDTH, Math.max(MIN_CARD_WIDTH, Math.round(widthPx)));
}

/**
 * Maps continuous Picasa zoom card width to discrete backend thumbnail buckets (`specs/06` Section 6):
 * `<= 190px -> sm`, `191..=310px -> md`, `> 310px -> lg`.
 */
export function cardWidthToThumbSize(widthPx: number): ThumbSize {
  const clamped = clampCardWidth(widthPx);
  if (clamped <= 190) return 'sm';
  if (clamped <= 310) return 'md';
  return 'lg';
}
