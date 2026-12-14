'use client';

export function SettingsDivider({ label }: { label?: string }) {
  if (label) {
    return (
      <div className="flex items-center gap-4 py-2">
        <div className="h-px flex-1 bg-[#E6E3F2]" />
        <span className="shrink-0 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
          {label}
        </span>
        <div className="h-px flex-1 bg-[#E6E3F2]" />
      </div>
    );
  }
  return <div className="my-2 h-px bg-[#E6E3F2]" />;
}
