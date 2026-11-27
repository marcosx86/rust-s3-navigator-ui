import { Shield } from 'lucide-react';
import type { PermissionSummaryBadge } from '../../api/client';
import { badgeStyle } from './helpers';

interface PermissionBadgeProps {
  badge?: PermissionSummaryBadge;
  onClick: () => void;
}

export function PermissionBadge({ badge, onClick }: PermissionBadgeProps) {
  const { label, classes } = badgeStyle(badge);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-opacity hover:opacity-90 ${classes}`}
      title="Open Permissions Inspector (Policy, ACL, and Write Probe)"
    >
      <Shield className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
}
