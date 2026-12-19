import { redirect } from 'next/navigation';
import { legacyUtilitiesRedirect } from '@/config/utility-routes';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(legacyUtilitiesRedirect('/utilities', await searchParams));
}
