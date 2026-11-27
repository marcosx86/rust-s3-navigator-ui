import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionBar } from '../src/features/browser/ActionBar';
import { MediaCard, type ObjectActionGates } from '../src/features/gallery/MediaCard';
import { getCapabilityGate } from '../src/features/permissions/helpers';
import { ToastProvider } from '../src/components/ToastProvider';
import { emitAccessDenied, onAccessDenied, type BucketPermissionReport, type CapabilityKey, type CapabilityStatus } from '../src/api/client';

function buildReport(overrides: Partial<Record<CapabilityKey, { status: CapabilityStatus; source?: 'policy' | 'probe' | 'observed_error'; reason: string }>>): BucketPermissionReport {
  const baseKeys: CapabilityKey[] = [
    'head_bucket',
    'list_objects',
    'read_object',
    'read_object_tags',
    'presign_get',
    'write_object',
    'write_object_tags',
    'delete_object',
    'copy_object',
    'rename_or_move',
    'presign_put',
  ];

  const capabilities: BucketPermissionReport['capabilities'] = {};
  for (const key of baseKeys) {
    const ov = overrides[key];
    capabilities[key] = {
      status: ov?.status ?? 'allowed',
      source: ov?.source ?? 'probe',
      reason: ov?.reason ?? `${key} permitted`,
      s3_actions: [],
      checked_at: new Date().toISOString(),
    };
  }

  return {
    acl_evaluated: false,
    bucket: 'media',
    capabilities,
    effective_prefix: '',
    evaluated_at: new Date().toISOString(),
    policy_evaluated: true,
    prefix: '',
    profile_id: 'test',
    summary_badge: 'read-only',
    write_probe_executed: true,
  };
}

function buildGates(report: BucketPermissionReport): ObjectActionGates {
  return {
    read: getCapabilityGate(report, 'read_object'),
    write: getCapabilityGate(report, 'write_object'),
    copy: getCapabilityGate(report, 'copy_object'),
    move: getCapabilityGate(report, 'rename_or_move'),
    delete: getCapabilityGate(report, 'delete_object'),
    readTags: getCapabilityGate(report, 'read_object_tags'),
    writeTags: getCapabilityGate(report, 'write_object_tags'),
    presignGet: getCapabilityGate(report, 'presign_get'),
  };
}

describe('Permission Engine Gating UI', () => {
  it('disables write/mutate controls with exact reason tooltips on read-only and list-only fixtures', async () => {
    const user = userEvent.setup();

    const readOnlyReport = buildReport({
      read_object: { status: 'allowed', reason: 'GetObject allowed' },
      write_object: { status: 'denied', source: 'policy', reason: 'PutObject denied by bucket policy' },
      copy_object: { status: 'denied', source: 'policy', reason: 'Copy denied because write is denied' },
      rename_or_move: { status: 'denied', source: 'policy', reason: 'Move denied because write/delete denied' },
      delete_object: { status: 'denied', source: 'policy', reason: 'DeleteObject denied by IAM' },
    });
    const roGates = buildGates(readOnlyReport);

    const { rerender } = render(
      <ToastProvider>
        <ActionBar
          selectedCount={1}
          totalSelectableCount={3}
          gates={roGates}
          onUploadFiles={vi.fn()}
          onNewFolder={vi.fn()}
          onSelectAllPage={vi.fn()}
          onClearSelection={vi.fn()}
          onBatchDownload={vi.fn()}
          onBatchMove={vi.fn()}
          onBatchCopy={vi.fn()}
          onBatchDelete={vi.fn()}
        />
        <MediaCard
          profileId="p1"
          bucket="media"
          item={{ kind: 'object', key: 'photo.jpg', name: 'photo.jpg', size: 1024, media_kind: 'image' }}
          thumbSize="md"
          selected={false}
          selectionActive={false}
          gates={roGates}
          onToggleSelect={vi.fn()}
          onOpenPreview={vi.fn()}
          onOpenTags={vi.fn()}
          onOpenCopy={vi.fn()}
          onOpenMove={vi.fn()}
          onOpenPresign={vi.fn()}
          onOpenDelete={vi.fn()}
        />
      </ToastProvider>,
    );

    const uploadBtn = screen.getByRole('button', { name: 'Upload' });
    expect(uploadBtn).toBeDisabled();
    expect(uploadBtn).toHaveAttribute('aria-disabled', 'true');
    expect(uploadBtn.title).toContain('PutObject denied by bucket policy');
    expect(uploadBtn.title).toContain('policy');

    const newFolderBtn = screen.getByRole('button', { name: 'New Folder' });
    expect(newFolderBtn).toBeDisabled();

    const batchDelete = screen.getByRole('button', { name: 'Delete' });
    expect(batchDelete).toBeDisabled();
    expect(batchDelete.title).toContain('DeleteObject denied by IAM');

    const downloadBtn = screen.getByRole('button', { name: 'Download' });
    expect(downloadBtn).toBeEnabled();

    await user.click(screen.getByLabelText('Actions for photo.jpg'));
    expect(screen.getByRole('menuitem', { name: 'Rename / Move' })).toBeDisabled();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeDisabled();

    // Switch to full read-write report -> controls enable cleanly
    const rwReport = buildReport({
      write_object: { status: 'allowed', reason: 'Write allowed' },
      copy_object: { status: 'allowed', reason: 'Copy allowed' },
      rename_or_move: { status: 'allowed', reason: 'Move allowed' },
      delete_object: { status: 'allowed', reason: 'Delete allowed' },
    });
    const rwGates = buildGates(rwReport);

    rerender(
      <ToastProvider>
        <ActionBar
          selectedCount={1}
          totalSelectableCount={3}
          gates={rwGates}
          onUploadFiles={vi.fn()}
          onNewFolder={vi.fn()}
          onSelectAllPage={vi.fn()}
          onClearSelection={vi.fn()}
          onBatchDownload={vi.fn()}
          onBatchMove={vi.fn()}
          onBatchCopy={vi.fn()}
          onBatchDelete={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByRole('button', { name: 'Upload' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Move' })).toBeEnabled();

    // List-only fixture denies Download too
    const listOnlyGates = buildGates(
      buildReport({
        read_object: { status: 'denied', source: 'probe', reason: 'GetObject 403 denied' },
        write_object: { status: 'denied', source: 'probe', reason: 'Write denied' },
      }),
    );
    rerender(
      <ToastProvider>
        <ActionBar
          selectedCount={1}
          totalSelectableCount={1}
          gates={listOnlyGates}
          onUploadFiles={vi.fn()}
          onNewFolder={vi.fn()}
          onSelectAllPage={vi.fn()}
          onClearSelection={vi.fn()}
          onBatchDownload={vi.fn()}
          onBatchMove={vi.fn()}
          onBatchCopy={vi.fn()}
          onBatchDelete={vi.fn()}
        />
      </ToastProvider>,
    );
    const listOnlyDl = screen.getByRole('button', { name: 'Download' });
    expect(listOnlyDl).toBeDisabled();
    expect(listOnlyDl.title).toContain('GetObject 403 denied');
  });

  it('notifies subscribers when 403 S3_ACCESS_DENIED interceptor fires', () => {
    const spy = vi.fn();
    const unsub = onAccessDenied(spy);
    act(() => {
      emitAccessDenied({
        profileId: 'p1',
        bucket: 'media',
        error: {
          code: 'S3_ACCESS_DENIED',
          message: 'S3 denied PutObject',
          status: 403,
          action: 'write_object',
          resource: 's3://media/a.jpg',
          request_id: 'req-9',
        },
      });
    });
    unsub();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        profileId: 'p1',
        bucket: 'media',
      }),
    );
  });
});
