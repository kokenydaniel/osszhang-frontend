'use client';

import { Button } from '@/components/ui/button';

interface ModalFormFooterProps {
  onCancel: () => void;
  submitLabel?: string;
  cancelLabel?: string;
  submitDisabled?: boolean;
  loading?: boolean;
  /** Shown while loading; defaults to "Mentés…". */
  loadingLabel?: string;
  submitType?: 'submit' | 'button';
  onSubmit?: () => void;
  submitIcon?: React.ReactNode;
  submitVariant?: 'default' | 'destructive';
}

/**
 * Shared create/edit modal footer: outline cancel + primary submit,
 * equal width, separated from the form by a hairline. Every modal
 * form should end with this instead of a hand-rolled button row.
 */
export function ModalFormFooter({
  onCancel,
  submitLabel = 'Mentés',
  cancelLabel = 'Mégse',
  submitDisabled,
  loading,
  loadingLabel = 'Mentés…',
  submitType = 'submit',
  onSubmit,
  submitIcon,
  submitVariant = 'default',
}: ModalFormFooterProps) {
  return (
    <div className="sticky bottom-0 z-10 -mb-1 flex flex-wrap items-center gap-2 border-t border-[#D9E2EF] bg-white pb-1 pt-3 max-sm:grid max-sm:grid-cols-2">
      <Button type="button" variant="outline" className="min-h-11 min-w-0 flex-1" onClick={onCancel} disabled={loading}>
        {cancelLabel}
      </Button>
      <Button
        type={submitType}
        variant={submitVariant}
        className="min-h-11 min-w-0 flex-1"
        disabled={submitDisabled || loading}
        loading={loading}
        onClick={submitType === 'button' ? onSubmit : undefined}
      >
        {submitIcon}
        {loading ? loadingLabel : submitLabel}
      </Button>
    </div>
  );
}
