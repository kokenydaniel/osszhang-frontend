import classNames from 'classnames';

type Status = 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'primary';

interface StatusPillProps {
  status?: Status;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
  size?: 'xs' | 'sm';
}

const styles: Record<Status, { bg: string; text: string; dot: string }> = {
  success: { bg: 'bg-[#E7F6EE]', text: 'text-[#177A4C]', dot: 'bg-[#177A4C]' },
  danger: { bg: 'bg-[#FDEBEC]', text: 'text-[#B42332]', dot: 'bg-[#B42332]' },
  warning: { bg: 'bg-[#FDF0DC]', text: 'text-[#9A5F04]', dot: 'bg-[#9A5F04]' },
  info: { bg: 'bg-[#E8F1FC]', text: 'text-[#1F5FA8]', dot: 'bg-[#1F5FA8]' },
  primary: { bg: 'bg-[#EFEDFD]', text: 'text-[#5748D6]', dot: 'bg-[#6D5DF6]' },
  neutral: { bg: 'bg-[#F4F2FE]', text: 'text-[#6E6A82]', dot: 'bg-[#6E6A82]' },
};

export function StatusPill({ status = 'neutral', dot, children, className, size = 'sm' }: StatusPillProps) {
  const s = styles[status];
  return (
    <span
      className={classNames(
        'inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap rounded-full font-bold',
        size === 'xs' ? 'px-[9px] py-[2px] text-xs' : 'px-[9px] py-[2px] text-xs',
        s.bg,
        s.text,
        className,
      )}
    >
      {dot && <span className={classNames('h-1.5 w-1.5 shrink-0 rounded-full', s.dot)} />}
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}
