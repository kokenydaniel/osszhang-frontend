'use client';

export function SettingsDivider({ label }: { label?: string }) {
  if (label) {
    return (
      <div className="flex items-center gap-4 py-2">
        <div className="h-px flex-1 bg-[#D9E2EF]" />
        <span className="shrink-0 text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84]">
          {label}
        </span>
        <div className="h-px flex-1 bg-[#D9E2EF]" />
      </div>
    );
  }
  return <div className="my-2 h-px bg-[#D9E2EF]" />;
}
