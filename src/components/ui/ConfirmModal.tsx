'use client';

import { Modal } from './Modal';
import { AlertTriangle } from 'lucide-react';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: 'danger' | 'warning' | 'info';
  overlayZIndex?: number;
  confirmLoading?: boolean;
}

export function ConfirmModal({
  isOpen, onClose, onConfirm, title, message,
  confirmText = 'Törlés', cancelText = 'Mégse', type = 'danger',
  overlayZIndex,
  confirmLoading = false,
}: ConfirmModalProps) {
  const handleClose = () => {
    if (confirmLoading) return;
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      icon={<AlertTriangle size={18} />}
      tone={type === 'danger' ? 'danger' : 'default'}
      overlayZIndex={overlayZIndex}
      dismissible={!confirmLoading}
      size="sm"
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-[#13233B] leading-relaxed">{message}</p>
        <ModalFormFooter
          onCancel={handleClose}
          cancelLabel={cancelText}
          submitLabel={confirmText}
          loadingLabel={`${confirmText}…`}
          submitType="button"
          submitVariant={type === 'danger' ? 'destructive' : 'default'}
          loading={confirmLoading}
          onSubmit={() => void onConfirm()}
        />
      </div>
    </Modal>
  );
}
