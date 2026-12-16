'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { InsuranceReminderBanner } from '@/components/insurance/insurance-reminder-banner';
import type { InsuranceUpcomingReminder } from '@/types/insurance';

type Props = {
  upcoming: InsuranceUpcomingReminder[];
  reminderDays: number;
};

export function DashboardInsuranceReminder({ upcoming, reminderDays }: Props) {
  return (
    <InsuranceReminderBanner
      upcoming={upcoming}
      reminderDays={reminderDays}
      action={
        <Link
          href="/insurance"
          className="text-xs font-bold text-[#125E9F] hover:underline shrink-0 inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 px-2 -my-2"
        >
          Részletek <ChevronRight size={11} />
        </Link>
      }
    />
  );
}
