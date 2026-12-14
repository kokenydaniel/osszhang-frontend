'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { InsightBanner } from '@/components/design';
import { Button } from '@/components/ui/button';
import type { MissingDocMonth } from '@/hooks/useBusinessDocumentCoverage';

const MONTH_NAMES = [
  'január',
  'február',
  'március',
  'április',
  'május',
  'június',
  'július',
  'augusztus',
  'szeptember',
  'október',
  'november',
  'december',
];

interface BusinessDocumentCoverageAlertProps {
  missingMonths: MissingDocMonth[];
  onJumpToMonth: (year: number, month: number) => void;
}

export function BusinessDocumentCoverageAlert({
  missingMonths,
  onJumpToMonth,
}: BusinessDocumentCoverageAlertProps) {
  const [expanded, setExpanded] = useState(false);

  if (missingMonths.length === 0) return null;

  const count = missingMonths.length;

  if (count === 1) {
    const { year, month } = missingMonths[0];
    const monthName = MONTH_NAMES[month - 1];

    return (
      <InsightBanner
        tone="warning"
        icon={AlertTriangle}
        title={`Hiányzó könyvelési anyag: ${year}. ${monthName}`}
        action={
          <Button
            size="xs"
            variant="outline"
            className="shrink-0 border-[#E6E3F2] bg-white font-bold text-[#211D33] hover:bg-[#EFEDFD]"
            onClick={() => onJumpToMonth(year, month)}
          >
            Ugrás a hónapra
            <ArrowRight size={12} className="ml-1" />
          </Button>
        }
      >
        A lezárult hónapra még egyetlen könyvelési dokumentum sincs feltöltve.
      </InsightBanner>
    );
  }

  return (
    <InsightBanner
      tone="warning"
      icon={AlertTriangle}
      title={`${count} lezárult hónapra nincs még feltöltve könyvelési anyag`}
      action={
        <Button
          size="xs"
          variant="ghost"
          className="font-bold text-[#211D33] hover:bg-[#EFEDFD]"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Kevesebb mutató' : 'Hónapok mutatása'}
          {expanded ? <ChevronUp size={13} className="ml-1" /> : <ChevronDown size={13} className="ml-1" />}
        </Button>
      }
    >
      <div>
        <span>Kérjük, visszamenőleg ellenőrizd és pótold a könyvelési csomagodat a lezárult időszakokra.</span>
        {expanded && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E6E3F2] pt-2">
            {missingMonths.map(({ year, month }) => {
              const monthName = MONTH_NAMES[month - 1];
              return (
                <button
                  key={`${year}-${month}`}
                  type="button"
                  onClick={() => onJumpToMonth(year, month)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#E6E3F2] bg-white px-3 py-1 text-left text-xs font-bold text-[#211D33] transition-colors hover:bg-[#EFEDFD] lg:min-h-0 lg:px-[9px] lg:py-[2px]"
                  title="Ugrás a dokumentumokhoz"
                >
                  <span>{year}. {String(month).padStart(2, '0')}. ({monthName})</span>
                  <ArrowRight size={11} className="text-[#5748D6]" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </InsightBanner>
  );
}
