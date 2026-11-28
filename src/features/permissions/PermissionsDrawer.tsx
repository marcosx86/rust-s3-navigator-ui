import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  FlaskConical,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  apiClient,
  toApiError,
  unwrapApiResult,
  type BucketPermissionReport,
  type CapabilityStatus,
} from '../../api/client';
import { Drawer } from '../../components/Modal';
import { useToasts } from '../../components/ToastProvider';
import { CAPABILITY_GROUPS, badgeStyle } from './helpers';

interface PermissionsDrawerProps {
  open: boolean;
  profileId: string;
  bucket: string;
  effectivePrefix: string;
  report?: BucketPermissionReport | null;
  disableEscape?: boolean;
  onClose: () => void;
  onUpdatedReport?: (report: BucketPermissionReport) => void;
}

type InspectorTab = 'capabilities' | 'policy' | 'acl';

export function PermissionsDrawer({
  open,
  profileId,
  bucket,
  effectivePrefix,
  report,
  disableEscape = false,
  onClose,
  onUpdatedReport,
}: PermissionsDrawerProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();
  const [tab, setTab] = useState<InspectorTab>('capabilities');

  const policyQuery = useQuery({
    queryKey: ['policy', profileId, bucket],
    enabled: open && Boolean(profileId && bucket) && tab === 'policy',
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/policy',
        { params: { path: { profile_id: profileId, bucket } } },
      );
      return unwrapApiResult(res, 'Failed to load bucket policy');
    },
  });

  const aclQuery = useQuery({
    queryKey: ['acl', profileId, bucket],
    enabled: open && Boolean(profileId && bucket) && tab === 'acl',
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/acl',
        { params: { path: { profile_id: profileId, bucket } } },
      );
      return unwrapApiResult(res, 'Failed to load bucket ACL');
    },
  });

  const probeMut = useMutation({
    mutationFn: async (includeWriteProbe: boolean) => {
      const res = await apiClient.POST(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/permissions/probe',
        {
          params: { path: { profile_id: profileId, bucket } },
          body: {
            prefix: effectivePrefix || undefined,
            include_write_probe: includeWriteProbe,
            force_refresh: true,
          },
        },
      );
      return unwrapApiResult(res, 'Permission probe failed');
    },
    onSuccess: async (nextReport, includeWriteProbe) => {
      onUpdatedReport?.(nextReport);
      await queryClient.invalidateQueries({ queryKey: ['permissions', profileId, bucket] });
      await queryClient.invalidateQueries({ queryKey: ['objects', profileId, bucket] });
      pushToast({
        variant: 'success',
        title: includeWriteProbe
          ? 'Write probe completed cleanly'
          : 'Permissions refreshed',
        description: `Effective badge: ${badgeStyle(nextReport.summary_badge).label}`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Probe failed',
        description: toApiError(err).message,
      });
    },
  });

  const summary = badgeStyle(report?.summary_badge);

  return (
    <Drawer
      open={open}
      disableEscape={disableEscape}
      onClose={onClose}
      wide
      title={`Permissions Inspector · s3://${bucket}/${effectivePrefix}`}
      subtitle="Multi-layer evaluation combining IAM Policy, ACLs, safe read probes, and optional write probes."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${summary.classes}`}
            >
              {summary.label}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {report?.policy_evaluated ? 'Policy checked' : 'No policy'} ·{' '}
              {report?.acl_evaluated ? 'ACL checked' : 'ACL skipped/unsupported'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!bucket || probeMut.isPending}
              onClick={() => probeMut.mutate(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${probeMut.isPending ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={!bucket || probeMut.isPending}
              onClick={() => probeMut.mutate(true)}
              title="Runs CreateMultipartUpload + immediate AbortMultipartUpload leaving zero committed objects"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {probeMut.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5" />
              )}
              Test Write Permissions
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Write testing executes an immediately aborted multipart initiation (`AbortMultipartUpload`)
          leaving zero objects in S3.
        </p>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
          {(['capabilities', 'policy', 'acl'] as InspectorTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`border-b-2 px-3 py-2 text-xs font-semibold capitalize transition-colors ${
                tab === t
                  ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t === 'acl' ? 'ACL Grants' : t === 'policy' ? 'Bucket Policy' : 'Capabilities'}
            </button>
          ))}
        </div>

        {tab === 'capabilities' && (
          <div className="space-y-4">
            {CAPABILITY_GROUPS.map((group) => (
              <div key={group.title} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {group.title}
                </h3>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50">
                  {group.keys.map((key) => {
                    const dec = report?.capabilities?.[key];
                    return (
                      <div key={key} className="flex items-start justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {key}
                            </span>
                            {dec && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {dec.source}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {dec?.reason ?? 'Not evaluated yet'}
                          </p>
                        </div>
                        <StatusPill status={dec?.status ?? 'unknown'} />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'policy' && (
          <div className="space-y-3">
            {policyQuery.isLoading ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading bucket policy…
              </div>
            ) : policyQuery.isError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                {toApiError(policyQuery.error).message}
              </div>
            ) : policyQuery.data?.error_if_denied ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                {policyQuery.data.error_if_denied}
              </div>
            ) : policyQuery.data?.has_policy ? (
              <>
                <div className="flex flex-wrap gap-2 text-xs">
                  {policyQuery.data.is_public !== null &&
                    policyQuery.data.is_public !== undefined && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          policyQuery.data.is_public
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {policyQuery.data.is_public ? 'Public Policy Active' : 'Private Policy'}
                      </span>
                    )}
                </div>
                <pre className="thin-scrollbar overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                  {JSON.stringify(policyQuery.data.raw_json, null, 2)}
                </pre>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No bucket policy attached (`NoSuchBucketPolicy`).
              </p>
            )}
          </div>
        )}

        {tab === 'acl' && (
          <div className="space-y-3">
            {aclQuery.isLoading ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading ACL grants…
              </div>
            ) : aclQuery.isError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                {toApiError(aclQuery.error).message}
              </div>
            ) : !aclQuery.data?.supported ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {aclQuery.data?.note ?? 'ACLs are disabled or unsupported for this bucket.'}
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Grantee</th>
                      <th className="px-3 py-2 font-semibold">Type</th>
                      <th className="px-3 py-2 font-semibold">Permission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(aclQuery.data.grants ?? []).map((g, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-mono">{g.grantee}</td>
                        <td className="px-3 py-2">{g.grantee_type}</td>
                        <td className="px-3 py-2 font-semibold">{g.permission}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
}

function StatusPill({ status }: { status: CapabilityStatus }) {
  switch (status) {
    case 'allowed':
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" /> Allowed
        </span>
      );
    case 'denied':
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
          <XCircle className="h-3 w-3" /> Denied
        </span>
      );
    case 'unsupported':
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <ShieldAlert className="h-3 w-3" /> Unsupported
        </span>
      );
    default:
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
          <HelpCircle className="h-3 w-3" /> Unknown
        </span>
      );
  }
}
