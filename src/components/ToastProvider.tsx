import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastInput {
  variant?: ToastVariant;
  title: string;
  description?: string;
  actionLabel?: string;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'variant' | 'title'>> {
  id: number;
  description?: string;
  actionLabel?: string;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => void;
  dismissToast: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (input: ToastInput) => {
      const id = nextToastId++;
      const variant = input.variant ?? 'info';
      const item: ToastItem = {
        id,
        variant,
        title: input.title,
        description: input.description,
        actionLabel: input.actionLabel,
      };
      setToasts((prev) => [...prev.slice(-4), item]);
      const ttl = input.durationMs ?? 5500;
      if (ttl > 0) {
        window.setTimeout(() => {
          dismissToast(id);
        }, ttl);
      }
    },
    [dismissToast],
  );

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white/95 p-3.5 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
          >
            <ToastIcon variant={toast.variant} />
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-medium text-slate-900 dark:text-slate-100">
                {toast.title}
              </div>
              {toast.description && (
                <p className="mt-0.5 break-words text-xs text-slate-600 dark:text-slate-300">
                  {toast.description}
                </p>
              )}
              {toast.actionLabel && (
                <span className="mt-1.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Action: {toast.actionLabel}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastIcon({ variant }: { variant: ToastVariant }) {
  switch (variant) {
    case 'success':
      return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />;
    case 'warning':
      return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />;
    case 'error':
      return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />;
    default:
      return <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />;
  }
}

export function useToasts(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToasts must be used inside ToastProvider');
  }
  return ctx;
}
