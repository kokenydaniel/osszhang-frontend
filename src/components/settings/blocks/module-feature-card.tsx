'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, FlaskConical, Sparkles } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { TierBadge } from '@/components/subscription/TierBadge';
import classNames from 'classnames';

function softComingSoonIconClass(iconClassName?: string): string {
  const base = 'border';
  if (!iconClassName) {
    return `${base} bg-[#E8F1FC] text-[#1F5FA8] border-[#E6E3F2]`;
  }
  if (iconClassName.includes('emerald')) {
    return `${base} bg-[#E7F6EE] text-[#177A4C] border-[#E6E3F2]`;
  }
  if (iconClassName.includes('violet')) {
    return `${base} bg-[#EFEDFD] text-[#5748D6] border-[#E6E3F2]`;
  }
  if (iconClassName.includes('rose')) {
    return `${base} bg-[#FDEBEC] text-[#B42332] border-[#E6E3F2]`;
  }
  if (iconClassName.includes('sky')) {
    return `${base} bg-[#E8F1FC] text-[#1F5FA8] border-[#E6E3F2]`;
  }
  if (iconClassName.includes('amber')) {
    return `${base} bg-[#FDF0DC] text-[#9A5F04] border-[#F2DCAE]`;
  }
  if (iconClassName.includes('teal')) {
    return `${base} bg-teal-100 text-teal-700 border-teal-200/90`;
  }
  return `${base} bg-[#E8F1FC] text-[#1F5FA8] border-[#E6E3F2]`;
}

function ModuleComingSoonCard({
  title,
  description,
  icon,
  iconClassName,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  iconClassName?: string;
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white">
      <div className="p-[22px] max-sm:p-3">
        <div className="flex gap-4 max-sm:gap-3 sm:gap-5">
          <div
            className={classNames(
              'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] [&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:shrink-0',
              softComingSoonIconClass(iconClassName),
            )}
          >
            {icon}
          </div>

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <h4 className="text-[15px] font-bold text-[#211D33]">{title}</h4>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F1FC] px-[9px] py-[2px] text-xs font-bold text-[#1F5FA8]">
                <Clock size={11} strokeWidth={2.5} />
                Hamarosan
              </span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#6E6A82] max-sm:hidden">{description}</p>
            <p className="mt-3 text-sm font-semibold text-[#211D33] max-sm:mt-1 max-sm:text-[13px]">
              Dolgozunk rajta — hamarosan elérhető lesz.
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-[#E6E3F2] bg-[#EFEDFD]/60 px-[22px] py-3.5 max-sm:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-white text-[#5748D6]">
            <Sparkles size={13} strokeWidth={2.3} />
          </div>
          <p className="text-[13px] font-semibold text-[#211D33]">
            Új modul — értesítünk, amint használható
          </p>
        </div>
      </div>
    </article>
  );
}

export function ModuleFeatureCard({
  title,
  description,
  enabled,
  onToggle,
  icon,
  iconClassName,
  tierBadge,
  comingSoon = false,
  platformPreview = false,
  children,
  footer,
}: {
  title: string;
  description: string;
  enabled: boolean;
  onToggle: (next: boolean) => void;
  icon: React.ReactNode;
  iconClassName?: string;
  tierBadge?: 'pro' | 'premium' | null;
  comingSoon?: boolean;
  platformPreview?: boolean;
  children?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const hasSettings = Boolean(children);
  const [expanded, setExpanded] = useState(false);
  const canConfigure = enabled && hasSettings && !comingSoon;

  useEffect(() => {
    if (!enabled) {
      setExpanded(false);
    }
  }, [enabled]);

  const showSettingsPanel = canConfigure && expanded;
  const showExpandControl = canConfigure;

  if (comingSoon) {
    return (
      <ModuleComingSoonCard
        title={title}
        description={description}
        icon={icon}
        iconClassName={iconClassName}
      />
    );
  }

  return (
    <article
      className={classNames(
        'flex flex-col overflow-hidden rounded-[10px] border bg-white transition-colors duration-200',
        enabled
          ? 'border-[#6D5DF6]/50 ring-1 ring-[#6D5DF6]/30'
          : 'border-[#E6E3F2]',
        platformPreview && 'border-[#E8890C]/60 ring-2 ring-[#E8890C]/40',
      )}
    >
      <div className="flex gap-3 p-[22px] max-sm:min-h-[64px] max-sm:items-center max-sm:p-3 sm:gap-4">
        <div
          className={classNames(
            'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] [&_svg]:h-[18px] [&_svg]:w-[18px]',
            enabled
              ? iconClassName ?? 'bg-[#EFEDFD] text-[#5748D6]'
              : 'bg-[#EFEDFD] text-[#6E6A82]',
          )}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h4 className="text-[15px] font-bold leading-snug text-[#211D33]">{title}</h4>
                <span
                  className={classNames(
                    'rounded-full px-[9px] py-[2px] text-xs font-bold',
                    enabled
                      ? 'bg-[#EFEDFD] text-[#5748D6]'
                      : 'bg-[#EFEDFD] text-[#6E6A82]',
                  )}
                >
                  {enabled ? 'Be' : 'Ki'}
                </span>
                {platformPreview ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF0DC] px-[9px] py-[2px] text-xs font-bold text-[#9A5F04]">
                    <FlaskConical size={10} strokeWidth={2.5} />
                    Fejlesztés alatt
                  </span>
                ) : null}
                {tierBadge ? <TierBadge tier={tierBadge} /> : null}
              </div>
              <p className="mt-2 max-w-prose text-[13px] leading-relaxed text-[#6E6A82] max-sm:hidden">{description}</p>
              {!enabled && (
                <p className="mt-2 text-xs italic text-[#6E6A82] max-sm:hidden">
                  Ki van kapcsolva — nem jelenik meg a menüben és a kapcsolódó beállítások rejtve maradnak.
                </p>
              )}
              {enabled && hasSettings && !expanded && (
                <p className="mt-2 text-xs text-[#6E6A82] max-sm:hidden">
                  A modul beállításai összecsukva — nyisd ki alul, ha szerkeszteni szeretnéd.
                </p>
              )}
            </div>
            <span className="-mr-2 -mt-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center">
              <Switch
                checked={enabled}
                onCheckedChange={onToggle}
                aria-label={`${title} ${enabled ? 'kikapcsolása' : 'bekapcsolása'}`}
                className="shrink-0"
              />
            </span>
          </div>
        </div>
      </div>

      {showSettingsPanel ? (
        <div className="space-y-4 border-t border-[#E6E3F2] bg-[#EFEDFD]/40 px-[22px] pb-4 pt-4 max-sm:space-y-3 max-sm:px-3 max-sm:py-3 [&_input]:min-h-11 sm:[&_input]:min-h-9 [&_select]:min-h-11 sm:[&_select]:min-h-9">{children}</div>
      ) : null}

      {showExpandControl || footer ? (
        <div
          className={classNames(
            'flex flex-col gap-3 border-t border-[#E6E3F2] px-[22px] py-3.5 max-sm:px-4',
            showSettingsPanel && 'pt-3',
          )}
        >
          {showExpandControl ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 w-full justify-center gap-1.5 sm:min-h-8"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
            >
              {expanded ? (
                <>
                  <ChevronUp size={14} />
                  Beállítások összecsukása
                </>
              ) : (
                <>
                  <ChevronDown size={14} />
                  Beállítások megnyitása
                </>
              )}
            </Button>
          ) : null}
          {footer ? (
            <div className="flex flex-wrap justify-end gap-2 [&>*]:min-h-11 [&>*]:w-full sm:[&>*]:min-h-9 sm:[&>*]:w-auto">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
