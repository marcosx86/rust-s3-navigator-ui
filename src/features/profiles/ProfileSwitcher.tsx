import { ChevronDown, Settings2 } from 'lucide-react';
import type { ProfileResponse } from '../../api/client';

interface ProfileSwitcherProps {
  profiles: ProfileResponse[];
  activeProfileId: string;
  onSelectProfile: (profileId: string) => void;
  onOpenManageProfiles: () => void;
}

export function ProfileSwitcher({
  profiles,
  activeProfileId,
  onSelectProfile,
  onOpenManageProfiles,
}: ProfileSwitcherProps) {
  const active = profiles.find((p) => p.id === activeProfileId);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Connection Profile
        </span>
        <button
          type="button"
          onClick={onOpenManageProfiles}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/50"
        >
          <Settings2 className="h-3.5 w-3.5" />
          Manage Profiles
        </button>
      </div>

      <div className="relative">
        <select
          aria-label="Active S3 Profile"
          value={activeProfileId}
          onChange={(e) => onSelectProfile(e.target.value)}
          disabled={profiles.length === 0}
          className="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-sm font-medium text-slate-900 shadow-xs focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {profiles.length === 0 ? (
            <option value="">No profiles configured</option>
          ) : (
            profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.is_default ? ' (default)' : ''}
                {p.anonymous ? ' · anonymous' : ''}
              </option>
            ))
          )}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-slate-400" />
      </div>

      {active && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate font-mono" title={active.endpoint_url ?? 'AWS S3 Default'}>
            {active.endpoint_url ?? `s3.${active.region}.amazonaws.com`}
          </span>
          {Object.keys(active.overridden_fields).length > 0 && (
            <span
              className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
              title="Some settings are shadowed at runtime by CLI, Env, or .env overrides"
            >
              Overridden
            </span>
          )}
        </div>
      )}
    </div>
  );
}
