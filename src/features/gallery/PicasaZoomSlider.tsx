import { ZoomIn, ZoomOut } from 'lucide-react';
import {
  MAX_CARD_WIDTH,
  MIN_CARD_WIDTH,
  cardWidthToThumbSize,
  clampCardWidth,
} from './zoom';

interface PicasaZoomSliderProps {
  value: number;
  onChange: (widthPx: number) => void;
}

export function PicasaZoomSlider({ value, onChange }: PicasaZoomSliderProps) {
  const clamped = clampCardWidth(value);
  const bucket = cardWidthToThumbSize(clamped);

  return (
    <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
      <ZoomOut className="h-3.5 w-3.5 text-slate-400" />
      <label htmlFor="picasa-zoom-slider" className="sr-only">
        Thumbnail zoom size
      </label>
      <input
        id="picasa-zoom-slider"
        aria-label="Thumbnail zoom size"
        type="range"
        min={MIN_CARD_WIDTH}
        max={MAX_CARD_WIDTH}
        step={2}
        value={clamped}
        onChange={(e) => onChange(clampCardWidth(Number(e.target.value)))}
        className="h-1.5 w-28 accent-sky-600 sm:w-36"
      />
      <ZoomIn className="h-3.5 w-3.5 text-slate-400" />
      <span
        data-testid="zoom-bucket-badge"
        className="w-20 font-mono text-[11px] text-slate-500 dark:text-slate-400"
      >
        {clamped}px · {bucket.toUpperCase()}
      </span>
    </div>
  );
}
