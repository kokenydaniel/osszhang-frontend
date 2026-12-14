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
          ? 'border-[#6D5DF6] bg-[#EFEDFD]'
          : disabled || loading
            ? 'cursor-not-allowed border-[#E6E3F2] bg-white opacity-60'
            : 'border-[#E6E3F2] bg-white hover:border-[#6D5DF6] hover:bg-[#EFEDFD]/50',
      )}
    >
      <div className="flex items-center gap-3.5 min-w-0 w-full">
        <div
          className={classNames(
            'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]',
            isDragging
              ? 'bg-[#6D5DF6] text-white'
              : 'bg-[#EFEDFD] text-[#5748D6]',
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
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#211D33]">
            <span>{loading ? 'Feltöltés folyamatban...' : title}</span>
          </div>
          <div className="truncate text-[13px] text-[#6E6A82] sm:whitespace-normal">
            {hint}
          </div>
        </div>
      </div>
    </div>
  );
}
