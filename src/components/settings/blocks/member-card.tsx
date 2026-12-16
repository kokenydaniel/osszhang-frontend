'use client';

export function MemberCard({
  initials,
  name,
  username,
  email,
  badges,
  actions,
  permissions,
}: {
  initials: string;
  name: string;
  username: string;
  email?: string | null;
  badges?: React.ReactNode;
  actions?: React.ReactNode;
  permissions: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-[10px] border border-[#D9E2EF] bg-white transition-colors hover:border-[#1673C4]/50">
      <div className="flex flex-col gap-3 p-[22px] max-sm:gap-2 max-sm:p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#1673C4] text-xs font-extrabold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-[#13233B]">{name}</p>
            <p className="mt-0.5 truncate text-[13px] text-[#5A6B84]">{email ? email : `@${username}`}</p>
            {badges && <div className="flex flex-wrap gap-1.5 mt-2 max-sm:mt-1">{badges}</div>}
          </div>
        </div>
        {actions && (
          <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto sm:max-w-[min(100%,280px)] sm:shrink-0 [&_button]:shrink-0 [&_select]:min-w-0 [&_select]:max-w-full [&_select]:flex-1 sm:[&_select]:w-auto sm:[&_select]:flex-none">
            {actions}
          </div>
        )}
      </div>
      <div className="border-t border-[#D9E2EF] bg-[#E3EEF9]/60 px-[22px] py-4 max-sm:px-3 max-sm:py-2.5">
        <p className="mb-2.5 text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84] max-sm:mb-1.5">Hozzáférés modulokhoz</p>
        <div className="flex flex-wrap gap-1.5">{permissions}</div>
      </div>
    </div>
  );
}
