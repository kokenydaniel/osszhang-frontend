'use client';

import React from 'react';
import classNames from 'classnames';
import { Upload, FileUp, Loader2 } from 'lucide-react';

export interface BusinessDocumentDropzoneProps {
  onUploadClick: () => void;
  loading?: boolean;
  disabled?: boolean;
  isDragging?: boolean;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  title?: string;
  hint?: string;
}

export function BusinessDocumentDropzone({
  onUploadClick,
  loading = false,
  disabled = false,
  isDragging = false,
  onDragOver,
  onDragLeave,
  onDrop,
  title = 'Fájl feltöltése vagy behúzása',
  hint = 'Húzd ide az egereddel, vagy kattints a tallózáshoz (PDF, JPG, PNG, XLS, CSV — max 20 MB)',
}: BusinessDocumentDropzoneProps) {
  return (
    <div
      onClick={disabled || loading ? undefined : onUploadClick}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !disabled && !loading) {
          e.preventDefault();
          onUploadClick();
        }
      }}
      className={classNames(
        'group relative mt-3 flex cursor-pointer select-none flex-wrap items-center justify-between gap-3 rounded-[10px] border-2 border-dashed p-4 text-left transition-colors',
        isDragging
          ? 'border-[#1673C4] bg-[#E3EEF9]'
          : disabled || loading
            ? 'cursor-not-allowed border-[#D9E2EF] bg-white opacity-60'
            : 'border-[#D9E2EF] bg-white hover:border-[#1673C4] hover:bg-[#E3EEF9]/50',
      )}
    >
      <div className="flex items-center gap-3.5 min-w-0 w-full">
        <div
          className={classNames(
            'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]',
            isDragging
              ? 'bg-[#1673C4] text-white'
              : 'bg-[#E3EEF9] text-[#125E9F]',
          )}
        >
          {loading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : isDragging ? (
            <FileUp size={20} strokeWidth={2.2} />
          ) : (
            <Upload size={18} strokeWidth={2.2} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#13233B]">
            <span>{loading ? 'Feltöltés folyamatban...' : title}</span>
          </div>
          <div className="truncate text-[13px] text-[#5A6B84] sm:whitespace-normal">
            {hint}
          </div>
        </div>
      </div>
    </div>
  );
}
