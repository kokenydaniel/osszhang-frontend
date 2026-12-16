'use client';

import Link from 'next/link';
import classNames from 'classnames';
import { ArrowRight, BookOpen, ExternalLink, Settings2 } from 'lucide-react';
import type { HelpAccessInfo } from '@/helpers/help-assistant';
import { PRICING_PATH, SETTINGS_MODULES_PATH } from '@/helpers/help-assistant';
import type { HelpAssistantLink } from '@/lib/api-client/clients/help-assistant-client';
import { Button } from '@/components/ui/button';

function renderSimpleMarkdown(text: string): React.ReactNode[] {
  const lines = text.split('\n');
  return lines.map((line, index) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    const content = parts.map((part, partIndex) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={partIndex} className="font-bold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={partIndex}>{part}</span>;
    });

    return (
      <span key={index} className="block whitespace-pre-wrap">
        {content}
      </span>
    );
  });
}

const ACCESS_BADGE: Record<HelpAccessInfo['kind'], { label: string; className: string }> = {
  available: { label: 'Elérhető', className: 'bg-[#E7F6EE] text-[#177A4C]' },
  enable_module: { label: 'Bekapcsolás szükséges', className: 'bg-[#FDF0DC] text-[#9A5F04]' },
  no_permission: { label: 'Nincs jogosultság', className: 'bg-[#FDEBEC] text-[#B42332]' },
  tier_locked: { label: 'Magasabb csomag', className: 'bg-[#E3EEF9] text-[#125E9F]' },
  coming_soon: { label: 'Hamarosan', className: 'bg-[#EEF4FB] text-[#5A6B84]' },
};

type HelpMessageBubbleProps = {
  role: 'user' | 'assistant';
  text: string;
  access?: HelpAccessInfo;
  pricingHref?: string;
  links?: HelpAssistantLink[];
  rejected?: boolean;
  compact?: boolean;
};

function linkIcon(kind: HelpAssistantLink['kind']) {
  if (kind === 'settings') return <Settings2 className="h-4 w-4 shrink-0" />;
  if (kind === 'pricing') return <ExternalLink className="h-4 w-4 shrink-0" />;
  if (kind === 'help') return <BookOpen className="h-4 w-4 shrink-0" />;
  return <ArrowRight className="h-4 w-4 shrink-0" />;
}

export function HelpMessageBubble({
  role,
  text,
  access,
  pricingHref,
  links,
  rejected,
  compact,
}: HelpMessageBubbleProps) {
  const isUser = role === 'user';
  const aiLinks = links ?? [];
  const hasLegacyActions = Boolean(access || pricingHref);
  const showAiLinks = !isUser && aiLinks.length > 0;

  return (
    <div className={classNames('flex', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={classNames(
          'max-w-[92%] min-w-0 break-words rounded-[10px] px-4 py-3 text-sm leading-relaxed',
          isUser
            ? 'bg-[#1673C4] text-white rounded-br-[8px]'
            : rejected
              ? 'bg-[#F7F9FC] text-[#5A6B84] border border-[#D9E2EF] rounded-bl-[8px]'
              : 'bg-[#EEF4FB] text-[#13233B] border border-[#D9E2EF] rounded-bl-[8px]',
          compact && 'text-[13px] px-3 py-2',
        )}
      >
        <div className="space-y-1">{renderSimpleMarkdown(text)}</div>

        {!isUser && access && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className={classNames('inline-flex items-center text-xs font-bold leading-[18px] px-[9px] py-[2px] rounded-full', ACCESS_BADGE[access.kind].className)}>
              {ACCESS_BADGE[access.kind].label}
              {access.tierLabel ? ` · ${access.tierLabel}` : ''}
            </span>
          </div>
        )}

        {showAiLinks && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {aiLinks.map((link) => (
              <Button
                key={`${link.path}-${link.label}`}
                asChild
                size="sm"
                variant={link.kind === 'pricing' ? 'default' : 'secondary'}
                className="min-h-11 px-3.5 text-[13px]"
              >
                <Link href={link.path}>
                  {link.kind !== 'pricing' && linkIcon(link.kind)}
                  {link.label}
                  {link.kind === 'pricing' && linkIcon(link.kind)}
                </Link>
              </Button>
            ))}
          </div>
        )}

        {!isUser && hasLegacyActions && !showAiLinks && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {access?.kind === 'available' && access.path && (
              <Button asChild size="sm" variant="secondary" className="min-h-11 px-3.5 text-[13px]">
                <Link href={access.path}>
                  Megnyitás
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              </Button>
            )}
            {access?.kind === 'enable_module' && (
              <Button asChild size="sm" variant="secondary" className="min-h-11 px-3.5 text-[13px]">
                <Link href={SETTINGS_MODULES_PATH}>
                  <Settings2 className="h-4 w-4 shrink-0" />
                  Modulok
                </Link>
              </Button>
            )}
            {(access?.kind === 'tier_locked' || pricingHref) && (
              <Button asChild size="sm" className="min-h-11 px-3.5 text-[13px]">
                <Link href={pricingHref ?? PRICING_PATH}>
                  Csomagok
                  <ExternalLink className="h-4 w-4 shrink-0" />
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
