import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Monitor, Moon, Palette, Sun } from 'lucide-react';

export type BaseTheme = 'system' | 'light' | 'dark';
export type CustomTheme =
  | 'oled'
  | 'nord'
  | 'dracula'
  | 'tokyo-night'
  | 'neon-dark'
  | 'paper'
  | 'solarized-light'
  | 'sage'
  | 'rose'
  | 'neon-light';
export type Theme = BaseTheme | CustomTheme;
export type ResolvedTheme = 'light' | 'dark';

export interface CustomThemeMeta {
  id: CustomTheme;
  label: string;
  polarity: ResolvedTheme;
  swatches: readonly [string, string, string];
}

export const CUSTOM_THEMES: readonly CustomThemeMeta[] = [
  { id: 'oled', label: 'Midnight OLED', polarity: 'dark', swatches: ['#000000', '#0c0e12', '#38bdf8'] },
  { id: 'nord', label: 'Nord Frost', polarity: 'dark', swatches: ['#242933', '#2e3440', '#88c0d0'] },
  { id: 'dracula', label: 'Dracula Studio', polarity: 'dark', swatches: ['#1e1f29', '#282a36', '#bd93f9'] },
  { id: 'tokyo-night', label: 'Tokyo Night', polarity: 'dark', swatches: ['#16161e', '#1a1b26', '#7aa2f7'] },
  { id: 'neon-dark', label: 'Neon Dark', polarity: 'dark', swatches: ['#070514', '#110d26', '#ff2bd6'] },
  { id: 'paper', label: 'Warm Paper', polarity: 'light', swatches: ['#faf7f2', '#ffffff', '#d97706'] },
  { id: 'solarized-light', label: 'Solarized Light', polarity: 'light', swatches: ['#fdf6e3', '#f5eed9', '#268bd2'] },
  { id: 'sage', label: 'Sage Botanical', polarity: 'light', swatches: ['#f3f7f4', '#ffffff', '#059669'] },
  { id: 'rose', label: 'Rose Quartz', polarity: 'light', swatches: ['#fdf7f9', '#ffffff', '#e11d48'] },
  { id: 'neon-light', label: 'Neon Light', polarity: 'light', swatches: ['#f2f7ff', '#ffffff', '#d900b8'] },
];

const CUSTOM_THEME_MAP = new Map<string, CustomThemeMeta>(
  CUSTOM_THEMES.map((meta) => [meta.id, meta]),
);

export function isCustomTheme(theme: Theme): theme is CustomTheme {
  return CUSTOM_THEME_MAP.has(theme);
}

export function getCustomThemeMeta(theme: Theme): CustomThemeMeta | undefined {
  return CUSTOM_THEME_MAP.get(theme);
}

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
  cycleTheme: () => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 's3nav-theme';

function resolveInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (
      saved === 'system' ||
      saved === 'light' ||
      saved === 'dark' ||
      (saved && CUSTOM_THEME_MAP.has(saved))
    ) {
      return saved as Theme;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function nextThemeMode(current: Theme): BaseTheme {
  if (current === 'system') return 'light';
  if (current === 'light') return 'dark';
  return 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(resolveInitialTheme);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    if (typeof mql.addListener === 'function') {
      mql.addListener(onChange);
      return () => mql.removeListener(onChange);
    }
  }, []);

  const customMeta = getCustomThemeMeta(theme);
  const resolvedTheme: ResolvedTheme = customMeta
    ? customMeta.polarity
    : theme === 'system'
      ? systemDark
        ? 'dark'
        : 'light'
      : theme === 'dark'
        ? 'dark'
        : 'light';

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (isCustomTheme(theme)) {
      root.setAttribute('data-theme', theme);
    } else {
      root.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }, [resolvedTheme, theme]);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);
  const cycleTheme = useCallback(
    () => setThemeState((prev) => nextThemeMode(prev)),
    [],
  );

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        setTheme,
        cycleTheme,
        toggleTheme: cycleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}

export function ThemeToggle() {
  const { theme, resolvedTheme, cycleTheme } = useTheme();
  const customMeta = getCustomThemeMeta(theme);
  const next = nextThemeMode(theme);
  const nextLabel = next === 'system' ? 'System' : next === 'light' ? 'Light' : 'Dark';
  const currentLabel = customMeta
    ? customMeta.label
    : theme === 'system'
      ? `System (${resolvedTheme})`
      : theme === 'light'
        ? 'Light'
        : 'Dark';
  const tooltip = `Theme: ${currentLabel} — click to switch to ${nextLabel}`;

  return (
    <button
      type="button"
      data-testid="theme-toggle"
      data-theme-mode={theme}
      onClick={cycleTheme}
      title={tooltip}
      aria-label={tooltip}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
    >
      {customMeta ? (
        <Palette className="h-4 w-4 text-sky-600 dark:text-sky-400" />
      ) : theme === 'system' ? (
        <Monitor className="h-4 w-4 text-sky-600 dark:text-sky-400" />
      ) : theme === 'light' ? (
        <Sun className="h-4 w-4 text-amber-500" />
      ) : (
        <Moon className="h-4 w-4 text-indigo-300" />
      )}
    </button>
  );
}
