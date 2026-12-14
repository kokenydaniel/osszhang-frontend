'use client';

import { ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AnimatedHeight } from '@/components/ui/AnimatedHeight';
import classNames from 'classnames';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  icon?: ReactNode;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  contentKey?: string | number;
  animateContent?: boolean;
  dismissible?: boolean;
  overlayZIndex?: number;
  /** Danger tone for destructive confirms (red icon pod). */
  tone?: 'default' | 'danger';
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  icon,
  description,
  size = 'md',
  contentKey,
  animateContent = true,
  dismissible = true,
  overlayZIndex = 400,
  tone = 'default',
}: ModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (isOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = 'unset';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!dismissible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, dismissible]);

  if (!mounted || !isOpen) return null;

  const sizeClass = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-3xl',
  }[size];

  return createPortal(
    <div
      className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      style={{ zIndex: overlayZIndex, background: 'oklch(0.22 0.015 260 / 40%)' }}
      onClick={dismissible ? onClose : undefined}
      role="presentation"
    >
      <div
        className={classNames(
          'w-full min-w-0 flex flex-col overflow-hidden bg-white text-[#211D33] border border-[#E6E3F2] shadow-xl',
          'max-h-[min(92dvh,100%)] sm:max-h-[90vh] sm:rounded-[10px] rounded-t-[10px]',
          'animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200',
          'transition-[max-width] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)]',
          sizeClass,
        )}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="relative shrink-0 overflow-hidden rounded-t-[10px] border-b border-[#E6E3F2] bg-white">
          <div className="flex items-center gap-3 px-[22px] py-4 pr-14 max-sm:px-4 max-sm:pr-14">
            {icon && (
              <div
                className={classNames(
                  'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] border border-[#E6E3F2] [&_svg]:size-[18px]',
                  tone === 'danger' ? 'bg-[#FDEBEC] text-[#B42332]' : 'bg-[#EFEDFD] text-[#6D5DF6]',
                )}
              >
                {icon}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <h2 id="modal-title" className="break-words text-base font-bold tracking-tight text-[#211D33] leading-snug">
                {title}
              </h2>
              {description && (
                <p className="text-[13px] text-[#6E6A82] mt-1 leading-relaxed max-w-prose">{description}</p>
              )}
            </div>
          </div>
          {dismissible && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="absolute top-2.5 right-2 min-h-11 min-w-11 text-[#6E6A82] hover:text-[#211D33] hover:bg-[#EFEDFD] rounded-[10px]"
              onClick={onClose}
              aria-label="Bezárás"
            >
              <X size={18} />
            </Button>
          )}
        </div>
        <div className="min-w-0 p-[22px] max-sm:p-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto overflow-x-hidden overscroll-contain min-h-0 flex-1">
          {animateContent ? (
            <AnimatedHeight contentKey={contentKey}>{children}</AnimatedHeight>
          ) : (
            children
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
