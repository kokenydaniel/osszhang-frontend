'use client';

export function SettingsSectionHeading({
  title,
  description,
  badge,
}: {
  title: string;
  description?: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[15px] font-bold text-[#211D33]">{title}</h3>
        {badge}
      </div>
      {description && <p className="text-[13px] leading-relaxed text-[#6E6A82]">{description}</p>}
    </div>
  );
}
