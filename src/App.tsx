import { useQuery } from '@tanstack/react-query';
import { HardDrive, ShieldCheck, Server } from 'lucide-react';
import { apiClient, parseApiError } from './api/client';

export function App() {
  const capabilities = useQuery({
    queryKey: ['system', 'capabilities'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/api/v1/system/capabilities');
      if (error) {
        const parsed = parseApiError(error);
        throw new Error(parsed?.message ?? 'Failed to fetch capabilities');
      }
      return data;
    },
  });

  const profiles = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/api/v1/profiles');
      if (error) {
        const parsed = parseApiError(error);
        throw new Error(parsed?.message ?? 'Failed to fetch profiles');
      }
      return data;
    },
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-xl w-full rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-3">
          <HardDrive className="w-7 h-7 text-sky-400" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Rust S3 Navigator
            </h1>
            <p className="text-sm text-slate-400">
              LTS Frontend Toolchain &amp; OpenAPI Contract Bootstrap
            </p>
          </div>
        </div>

        <div className="grid gap-3 text-sm">
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-4 py-3">
            <span className="flex items-center gap-2 text-slate-300">
              <Server className="w-4 h-4 text-emerald-400" />
              Backend Capabilities
            </span>
            <span className="text-slate-400">
              {capabilities.isLoading
                ? 'Connecting...'
                : capabilities.isError
                  ? 'Offline'
                  : `v${capabilities.data?.version} • FFmpeg ${capabilities.data?.ffmpeg_available ? 'ready' : 'missing'}`}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-4 py-3">
            <span className="flex items-center gap-2 text-slate-300">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              Configured Profiles
            </span>
            <span className="text-slate-400">
              {profiles.isLoading
                ? 'Loading...'
                : profiles.isError
                  ? 'Unavailable'
                  : `${profiles.data?.profiles.length ?? 0} profile(s)`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
export default App;
