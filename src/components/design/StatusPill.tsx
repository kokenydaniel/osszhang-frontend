import { Children, isValidElement, type ReactNode } from 'react';
import classNames from 'classnames';

type Status = 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'primary';

interface StatusPillProps {
  status?: Status;
  dot?: boolean;
  children: ReactNode;
  className?: string;
  size?: 'xs' | 'sm';
}

const styles: Record<Status, { bg: string; text: string; dot: string }> = {
  success: { bg: 'bg-[#E7F6EE]', text: 'text-[#177A4C]', dot: 'bg-[#177A4C]' },
  danger: { bg: 'bg-[#FDEBEC]', text: 'text-[#B42332]', dot: 'bg-[#B42332]' },
  warning: { bg: 'bg-[#FDF0DC]', text: 'text-[#9A5F04]', dot: 'bg-[#9A5F04]' },
  info: { bg: 'bg-[#E8F1FC]', text: 'text-[#1F5FA8]', dot: 'bg-[#1F5FA8]' },
  primary: { bg: 'bg-[#E3EEF9]', text: 'text-[#125E9F]', dot: 'bg-[#1673C4]' },
  neutral: { bg: 'bg-[#EEF4FB]', text: 'text-[#5A6B84]', dot: 'bg-[#5A6B84]' },
};

/**
 * Children are laid out as flex items so an icon and its label always sit
 * on one line. (Wrapping everything in a `truncate` span put the icon
 * above the text: Tailwind preflight makes lucide SVGs `display: block`,
 * which breaks the line inside an inline truncating span.)
 * Consecutive text fragments are coalesced into a single truncating span
 * so `{label}: {count}` keeps its natural spacing instead of flex gaps.
 */
function renderChildren(children: ReactNode): ReactNode[] {
  const parts: ReactNode[] = [];
  let text = '';

  const flushText = () => {
    if (text.trim()) {
      parts.push(
        <span key={`text-${parts.length}`} className="min-w-0 truncate">
          {text}
        </span>,
      );
    }
    text = '';
  };

  for (const child of Children.toArray(children)) {
    if (typeof child === 'string' || typeof child === 'number') {
      text += String(child);
    } else if (isValidElement(child)) {
      flushText();
      parts.push(child);
    }
  }
  flushText();
  return parts;
}

export function StatusPill({ status = 'neutral', dot, children, className, size = 'xs' }: StatusPillProps) {
  const s = styles[status];
  return (
    <span
      className={classNames(
        'inline-flex max-w-full min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full align-middle font-bold leading-none',
        '[&_svg]:block [&_svg]:shrink-0 [&>*]:min-w-0',
        size === 'sm'
          ? 'h-6 px-2.5 text-[13px] [&_svg]:size-3.5'
          : 'h-[22px] px-[9px] text-xs [&_svg]:size-3',
        s.bg,
        s.text,
        className,
      )}
    >
      {dot && <span className={classNames('h-1.5 w-1.5 shrink-0 rounded-full', s.dot)} />}
      {renderChildren(children)}
    </span>
  );
}
