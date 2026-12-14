import { Suspense } from 'react';
import type { Metadata } from 'next';
import { BankCallbackPage } from '@/components/bank/bank-callback-page';

export const metadata: Metadata = {
  title: 'MBH Bank összekapcsolása | Háztartás Menedzser',
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <BankCallbackPage />
    </Suspense>
  );
}
