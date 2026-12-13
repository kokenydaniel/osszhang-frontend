import { createPwaIcon } from '@/components/layout/pwa-icon';

export const runtime = 'edge';

export function GET() {
  return createPwaIcon({ size: 512, maskable: true });
}
