'use client';

import { Edit3, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface RowActionsProps {
  onEdit?: () => void;
  onDelete?: () => void;
  editTitle?: string;
  deleteTitle?: string;
  disabled?: boolean;
}

export function RowActions({
  onEdit,
  onDelete,
  editTitle = 'Szerkesztés',
  deleteTitle = 'Törlés',
  disabled,
}: RowActionsProps) {
  if (disabled) return null;

  return (
    <div className="flex items-center justify-end gap-1">
      {onEdit ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title={editTitle}
          aria-label={editTitle}
          onClick={onEdit}
          className="h-11 w-11 text-foreground/70 hover:text-foreground"
        >
          <Edit3 size={16} aria-hidden />
        </Button>
      ) : null}
      {onDelete ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title={deleteTitle}
          aria-label={deleteTitle}
          onClick={onDelete}
          className={
            onEdit
              ? 'ml-2 h-11 w-11 text-foreground/70 hover:bg-destructive/10 hover:text-destructive'
              : 'h-11 w-11 text-foreground/70 hover:bg-destructive/10 hover:text-destructive'
          }
        >
          <Trash2 size={16} aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}
