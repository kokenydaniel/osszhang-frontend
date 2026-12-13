'use client';

import * as React from 'react';
import { Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import classNames from 'classnames';

interface InfoTooltipProps {
  content: React.ReactNode;
  className?: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
  label?: string;
}

const DEFAULT_LABEL = 'További információ';

/** Extracts plain text from React children for use in aria-labels. */
export function reactNodeToText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(reactNodeToText).join(' ').trim();
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return reactNodeToText(props.children);
  }
  return '';
}

export function InfoTooltip({
  content,
  className,
  side = 'top',
  label = DEFAULT_LABEL,
}: InfoTooltipProps) {
  const [open, setOpen] = React.useState(false);

  if (!content) return null;

  // Guard against labels built by interpolating React elements
  // (which stringify to "[object Object]").
  const accessibleLabel =
    label && !label.includes('[object Object]') ? label : DEFAULT_LABEL;

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={classNames(
            // 20px visual, 44px tap target via the pseudo-element
            'relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
            'after:absolute after:-inset-3 after:content-[""]',
            'text-foreground/70 hover:text-primary hover:bg-primary/8 transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            open && 'bg-primary/10 text-primary ring-1 ring-primary/15',
            className,
          )}
          aria-label={accessibleLabel}
          aria-expanded={open}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen((prev) => !prev);
          }}
        >
          <Info size={14} strokeWidth={2.25} aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side={side}
        sideOffset={10}
        className="pointer-events-auto z-[450] max-w-[min(20rem,calc(100vw-2rem))] text-left whitespace-normal"
        onPointerDownOutside={() => setOpen(false)}
      >
        <span className="block text-[13px] leading-[1.5] text-foreground">
          {content}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

export function LabelWithInfo({
  children,
  info,
  className,
}: {
  children: React.ReactNode;
  info: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={classNames('inline-flex items-center gap-1.5 min-w-0', className)}>
      <span className="truncate">{children}</span>
      <InfoTooltip
        content={info}
        label={
          reactNodeToText(children)
            ? `${reactNodeToText(children)} – további információ`
            : undefined
        }
      />
    </span>
  );
}
