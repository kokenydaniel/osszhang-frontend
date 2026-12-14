'use client';

import classNames from 'classnames';
import { motion } from 'motion/react';
import { Slash } from 'lucide-react';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  breadcrumbs?: BreadcrumbItem[];
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}

export function PageHeader({ breadcrumbs, title, description, actions, meta, className }: PageHeaderProps) {
  return (
    <motion.header
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={classNames('relative flex min-w-0 max-w-full scroll-mt-20 flex-col gap-3', className)}
    >
            {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Morzsamenü" className="relative flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] text-[#6E6A82]">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="inline-flex min-w-0 max-w-full items-center gap-1.5">
              {i > 0 && <Slash size={14} className="shrink-0 text-[#CFC9EC]" />}
              {b.href ? (
                <a href={b.href} className="-my-2 inline-flex min-h-11 lg:min-h-9 min-w-0 items-center break-words py-2 lg:py-1.5 transition-colors hover:text-foreground">{b.label}</a>
              ) : (
                <span className={classNames('min-w-0 break-words', i === breadcrumbs.length - 1 && 'font-medium text-foreground')}>{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="relative flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-[26px] font-bold leading-tight text-[#211D33] max-sm:text-[22px]">
            {title}
          </h1>
          {description && (
            <div className="mt-1 min-w-0 max-w-2xl break-words text-sm leading-relaxed text-[#6E6A82] [&>*]:max-w-full">{description}</div>
          )}
        </div>
        {(actions || meta) && (
          <div className="flex flex-col gap-2 w-full min-w-0 max-w-full sm:w-auto sm:max-w-[min(100%,420px)] sm:items-end shrink-0 [&>*]:min-w-0 [&>*]:max-w-full">
            {meta}
            {actions && (
              <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:justify-end [&_a]:min-h-11 [&_button]:min-h-11 lg:[&_a]:min-h-9 lg:[&_button]:min-h-9 [&>*]:min-w-0 [&>*]:max-w-full [&_a]:max-w-full [&_button]:max-w-full">{actions}</div>
            )}
          </div>
        )}
      </div>
    </motion.header>
  );
}
