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
      className={classNames(
        'relative flex min-w-0 max-w-full scroll-mt-20 flex-col gap-3 max-sm:gap-2',
        // Mobile: the sticky topbar already names the page, so a header
        // with nothing but breadcrumb/title/description takes no space
        // and the first figure sits right under the topbar.
        !actions && !meta && 'max-sm:hidden',
        className,
      )}
    >
            {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Morzsamenü" className="relative hidden min-w-0 flex-wrap items-center gap-1.5 text-[13px] text-[#5A6B84] sm:flex">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="inline-flex min-w-0 max-w-full items-center gap-1.5">
              {i > 0 && <Slash size={14} className="shrink-0 text-[#B9D2EC]" />}
              {b.href ? (
                <a href={b.href} className="-my-2 inline-flex min-h-11 lg:min-h-9 min-w-0 items-center break-words py-2 lg:py-1.5 transition-colors hover:text-foreground">{b.label}</a>
              ) : (
                <span className={classNames('min-w-0 break-words', i === breadcrumbs.length - 1 && 'font-medium text-foreground')}>{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="relative flex min-w-0 flex-col gap-3 max-sm:gap-2 sm:flex-row sm:items-start sm:justify-between">
        {/* Title + description duplicate the topbar on mobile; the
            sr-only h1 keeps the document outline intact. */}
        <h1 className="sr-only sm:hidden">{title}</h1>
        <div className="hidden min-w-0 flex-1 sm:block">
          <h1 className="break-words text-[26px] font-bold leading-tight text-[#13233B] max-sm:text-[22px]">
            {title}
          </h1>
          {description && (
            <div className="mt-1 min-w-0 max-w-2xl break-words text-sm leading-relaxed text-[#5A6B84] [&>*]:max-w-full">{description}</div>
          )}
        </div>
        {(actions || meta) && (
          <div className="flex w-full min-w-0 max-w-full shrink-0 flex-row flex-wrap items-center gap-2 sm:w-auto sm:max-w-[min(100%,420px)] sm:flex-col sm:items-end [&>*]:min-w-0 [&>*]:max-w-full">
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
