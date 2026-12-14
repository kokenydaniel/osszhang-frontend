import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  variant?: 'default' | 'compact';
}

export function EmptyState({ icon: Icon, title, description, action, className, variant = 'default' }: EmptyStateProps) {
  if (variant === 'compact') {
    return (
      <p className={classNames('py-6 text-center text-sm text-foreground/70', className)}>
        {title}
      </p>
    );
  }

  return (
    <div
      className={classNames(
        'flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[#E6E3F2]',
        'bg-[#FAF9FF] p-4 py-8 text-center sm:p-[22px] sm:py-10',
        className,
      )}
    >
      {Icon ? (
        <div aria-hidden className="mb-3 flex h-11 w-11 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]">
          <Icon size={20} strokeWidth={1.8} />
        </div>
      ) : null}
      <p className="max-w-full break-words text-sm font-bold leading-snug text-[#211D33]">{title}</p>
      {description && <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-[#6E6A82]">{description}</p>}
      {action && <div className="mt-4 max-w-full [&_a]:inline-flex [&_a]:min-h-11 [&_a]:max-w-full [&_a]:items-center [&_button]:min-h-11 [&_button]:max-w-full">{action}</div>}
    </div>
  );
}
