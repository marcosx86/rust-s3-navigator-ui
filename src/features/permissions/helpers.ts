import type {
  BucketPermissionReport,
  CapabilityDecision,
  CapabilityKey,
  CapabilityStatus,
  PermissionSummaryBadge,
} from '../../api/client';

export interface CapabilityGate {
  status: CapabilityStatus;
  source?: string;
  reason: string;
  isDenied: boolean;
  tooltip: string;
}

/**
 * Evaluates permission state for a UI control and constructs consistent `reason` + `source` tooltips.
 */
export function getCapabilityGate(
  report: BucketPermissionReport | null | undefined,
  capability: CapabilityKey,
): CapabilityGate {
  const decision: CapabilityDecision | undefined = report?.capabilities?.[capability];
  if (!decision) {
    return {
      status: 'unknown',
      reason: 'Permissions have not finished evaluating yet.',
      isDenied: false,
      tooltip: 'Permissions evaluating — backend enforces S3 permissions dynamically.',
    };
  }

  const isDenied = decision.status === 'denied';
  return {
    status: decision.status,
    source: decision.source,
    reason: decision.reason,
    isDenied,
    tooltip: `${decision.reason} [${decision.source}]`,
  };
}

export function badgeStyle(badge?: PermissionSummaryBadge): {
  label: string;
  classes: string;
} {
  switch (badge) {
    case 'read-write':
      return {
        label: 'Read / Write',
        classes:
          'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      };
    case 'read-only':
      return {
        label: 'Read-Only',
        classes:
          'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
      };
    case 'write-only':
      return {
        label: 'Write-Only',
        classes:
          'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
      };
    case 'list-only':
      return {
        label: 'List-Only',
        classes:
          'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
      };
    case 'restricted':
      return {
        label: 'Restricted',
        classes:
          'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
      };
    default:
      return {
        label: 'Checking…',
        classes:
          'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      };
  }
}

export const CAPABILITY_GROUPS: ReadonlyArray<{
  title: string;
  keys: CapabilityKey[];
}> = [
  {
    title: 'Bucket Operations',
    keys: [
      'head_bucket',
      'list_objects',
      'get_bucket_location',
      'get_bucket_versioning',
      'get_bucket_policy',
      'get_bucket_acl',
      'get_bucket_cors',
      'list_multipart_uploads',
    ],
  },
  {
    title: 'Read & Inspection',
    keys: ['read_object', 'read_object_tags', 'read_object_acl', 'presign_get'],
  },
  {
    title: 'Write & Mutate',
    keys: [
      'write_object',
      'write_object_tags',
      'copy_object',
      'rename_or_move',
      'delete_object',
      'abort_multipart_upload',
      'presign_put',
    ],
  },
];
