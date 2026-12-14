'use client';

import Link from 'next/link';
import { Scale, ChevronRight } from 'lucide-react';
import { AccentPanel } from '@/components/design';
import type { DashboardBusinessTaxAlert } from '@/helpers/dashboard-business-tax-alert';

type Props = {
  alert: DashboardBusinessTaxAlert;
};

export function DashboardBusinessTaxBanner({ alert }: Props) {
  return (
    <AccentPanel
      tone={alert.tone}
      icon={Scale}
      title={alert.title}
      description={alert.description}
      action={
        <Link
          href="/business"
          className="text-xs font-bold text-[#5748D6] hover:underline shrink-0 inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 px-2 -my-2"
        >
          Vállalkozás <ChevronRight size={11} />
        </Link>
      }
    />
  );
}
