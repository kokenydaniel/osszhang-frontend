import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { ResetPasswordPage } from '@/components/auth/reset-password-page';

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background" role="status">
          <Loader2 size={24} className="animate-spin text-primary" aria-label="Betöltés" />
        </div>
      }
    >
      <ResetPasswordPage />
    </Suspense>
  );
}
