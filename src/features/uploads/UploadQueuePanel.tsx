import { CheckCircle2, RotateCw, UploadCloud, X, XCircle } from 'lucide-react';
import { formatBytes } from '../../components/format';
import type { UploadTaskItem } from './useUploadManager';

interface UploadQueuePanelProps {
  tasks: UploadTaskItem[];
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onClearDone: () => void;
}

export function UploadQueuePanel({
  tasks,
  onCancel,
  onRetry,
  onClearDone,
}: UploadQueuePanelProps) {
  if (tasks.length === 0) return null;

  const activeCount = tasks.filter(
    (t) => t.status === 'uploading' || t.status === 'queued',
  ).length;

  return (
    <div
      data-testid="upload-queue-panel"
      className="fixed bottom-4 left-4 z-30 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/70">
        <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
          <UploadCloud className="h-4 w-4 text-sky-500" />
          <span>
            {activeCount > 0
              ? `Uploading ${activeCount} file(s)…`
              : `Uploads (${tasks.length})`}
          </span>
        </div>
        {activeCount < tasks.length && (
          <button
            type="button"
            onClick={onClearDone}
            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Clear finished
          </button>
        )}
      </div>

      <div className="thin-scrollbar max-h-60 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        {tasks.map((t) => {
          const pct = t.size > 0 ? Math.min(100, Math.round((t.uploadedBytes / t.size) * 100)) : 100;
          return (
            <div key={t.id} className="space-y-1.5 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-slate-800 dark:text-slate-100" title={t.key}>
                  {t.file.name}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {t.status === 'completed' && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  )}
                  {t.status === 'error' && (
                    <button
                      type="button"
                      onClick={() => onRetry(t.id)}
                      aria-label={`Retry ${t.file.name}`}
                      className="rounded p-0.5 text-amber-500 hover:bg-amber-50"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {(t.status === 'uploading' || t.status === 'queued') && (
                    <button
                      type="button"
                      onClick={() => onCancel(t.id)}
                      aria-label={`Cancel ${t.file.name}`}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-slate-800"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {t.status === 'cancelled' && <XCircle className="h-4 w-4 text-slate-400" />}
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    t.status === 'error'
                      ? 'bg-rose-500'
                      : t.status === 'completed'
                        ? 'bg-emerald-500'
                        : 'bg-sky-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {formatBytes(t.uploadedBytes)} / {formatBytes(t.size)}
                  {t.multipart ? ' · multipart' : ''}
                </span>
                <span>
                  {t.status === 'uploading' && t.speedBps > 0
                    ? `${formatBytes(t.speedBps)}/s`
                    : t.status}
                </span>
              </div>
              {t.error && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">{t.error}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
