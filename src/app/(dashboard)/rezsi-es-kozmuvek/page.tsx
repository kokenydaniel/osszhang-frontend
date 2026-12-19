import { Suspense } from 'react';
import { Metadata } from 'next';
import { UtilitiesHomePage } from '@/components/utilities/unified/utilities-home-page';
import { ModulePageSkeleton } from '@/components/design';

export const metadata: Metadata = {
  title: 'Rezsi és közművek | Összhang',
};

export default function Page() {
  return (
    <Suspense fallback={<ModulePageSkeleton />}>
      <UtilitiesHomePage />
    </Suspense>
  );
}
