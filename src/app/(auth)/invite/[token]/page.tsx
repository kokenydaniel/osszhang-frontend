import { InviteAcceptPage } from '@/components/auth/invite-accept-page';

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InviteAcceptPage token={token} />;
}
