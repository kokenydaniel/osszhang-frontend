'use client';

import classNames from 'classnames';

export function FieldHint({ children, className }: { children: React.ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p
      className={classNames(
        'text-xs leading-snug',
        className ?? 'text-foreground/70',
      )}
    >
      {children}
    </p>
  );
}
