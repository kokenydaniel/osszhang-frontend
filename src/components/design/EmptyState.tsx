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
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-border',
        'bg-muted/30 px-5 py-8 text-center sm:px-6 sm:py-10',
        className,
      )}
    >
      {Icon ? (
        <div aria-hidden className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card text-foreground/70">
          <Icon size={20} strokeWidth={1.8} />
        </div>
      ) : null}
      <p className="max-w-full break-words text-sm font-medium text-foreground">{title}</p>
      {description && <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-foreground/70">{description}</p>}
      {action && <div className="mt-4 max-w-full [&_a]:inline-flex [&_a]:min-h-11 [&_a]:max-w-full [&_a]:items-center [&_button]:min-h-11 [&_button]:max-w-full">{action}</div>}
    </div>
  );
}
