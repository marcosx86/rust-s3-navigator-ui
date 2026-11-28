import { useRef, type RefObject } from 'react';
import {
  Copy,
  Download,
  FolderPlus,
  Move,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ObjectActionGates } from '../gallery/MediaCard';

interface ActionBarProps {
  selectedCount: number;
  totalSelectableCount: number;
  gates: ObjectActionGates;
  uploadInputRef?: RefObject<HTMLInputElement | null>;
  onUploadFiles: (files: FileList) => void;
  onNewFolder: () => void;
  onSelectAllPage: () => void;
  onClearSelection: () => void;
  onBatchDownload: () => void;
  onBatchMove: () => void;
  onBatchCopy: () => void;
  onBatchDelete: () => void;
}

export function ActionBar({
  selectedCount,
  totalSelectableCount,
  gates,
  uploadInputRef,
  onUploadFiles,
  onNewFolder,
  onSelectAllPage,
  onClearSelection,
  onBatchDownload,
  onBatchMove,
  onBatchCopy,
  onBatchDelete,
}: ActionBarProps) {
  const internalInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = uploadInputRef ?? internalInputRef;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          data-testid="file-upload-input"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onUploadFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <button
          type="button"
          disabled={gates.write.isDenied}
          aria-disabled={gates.write.isDenied}
          title={gates.write.isDenied ? gates.write.tooltip : 'Upload files to current folder'}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Upload className="h-3.5 w-3.5" />
          Upload
        </button>

        <button
          type="button"
          disabled={gates.write.isDenied}
          aria-disabled={gates.write.isDenied}
          title={gates.write.isDenied ? gates.write.tooltip : 'Create new folder'}
          onClick={onNewFolder}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          New Folder
        </button>
      </div>

      {selectedCount > 0 ? (
        <div
          data-testid="batch-action-bar"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs dark:border-sky-900 dark:bg-sky-950/40"
        >
          <span className="mr-1 font-semibold text-sky-900 dark:text-sky-200">
            {selectedCount} selected
          </span>

          <button
            type="button"
            disabled={gates.read.isDenied}
            aria-disabled={gates.read.isDenied}
            title={gates.read.isDenied ? gates.read.tooltip : 'Download selected files'}
            onClick={onBatchDownload}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-700 hover:bg-white disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>

          {selectedCount === 1 && (
            <>
              <button
                type="button"
                disabled={gates.move.isDenied}
                aria-disabled={gates.move.isDenied}
                title={gates.move.isDenied ? gates.move.tooltip : 'Move or rename object'}
                onClick={onBatchMove}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-700 hover:bg-white disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Move className="h-3.5 w-3.5" />
                Move
              </button>

              <button
                type="button"
                disabled={gates.copy.isDenied}
                aria-disabled={gates.copy.isDenied}
                title={gates.copy.isDenied ? gates.copy.tooltip : 'Copy object'}
                onClick={onBatchCopy}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-700 hover:bg-white disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </>
          )}

          <button
            type="button"
            disabled={gates.delete.isDenied}
            aria-disabled={gates.delete.isDenied}
            title={gates.delete.isDenied ? gates.delete.tooltip : 'Delete selected objects'}
            onClick={onBatchDelete}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-rose-600 hover:bg-rose-100 disabled:opacity-45 dark:text-rose-400 dark:hover:bg-rose-950/60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>

          <button
            type="button"
            onClick={onClearSelection}
            aria-label="Clear selection"
            className="ml-1 rounded p-1 text-slate-500 hover:bg-white dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        totalSelectableCount > 0 && (
          <button
            type="button"
            onClick={onSelectAllPage}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Select all ({totalSelectableCount})
          </button>
        )
      )}
    </div>
  );
}
