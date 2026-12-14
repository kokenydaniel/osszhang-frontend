'use client';

import classNames from 'classnames';
import { Trash2 } from 'lucide-react';

export function CategoryTag({
  name,
  color,
  onDelete,
}: {
  name: string;
  color?: string;
  onDelete: () => void;
}) {
  return (
    <div className="group flex items-center gap-2 rounded-[10px] border border-[#E6E3F2] bg-white px-3 py-2.5 text-sm transition-colors hover:border-[#6D5DF6]/50">
      <span
        className={classNames(
          'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] text-xs font-extrabold',
          !color && 'bg-[#EFEDFD] text-[#5748D6]',
        )}
        style={color ? { backgroundColor: `${color}22`, color } : undefined}
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="flex-1 truncate font-semibold text-[#211D33]">{name}</span>
      <button
        type="button"
        onClick={onDelete}
        className="-mr-1.5 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-[#6E6A82] opacity-100 transition-opacity hover:bg-[#FDEBEC] hover:text-[#B42332] sm:min-h-7 sm:min-w-7 sm:opacity-0 sm:group-hover:opacity-100"
        aria-label={`${name} törlése`}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}
