import { FeatureFlagsPage } from '@/components/admin/feature-flags-page';

export default function Page() {
  return (
    <FeatureFlagsPage
      category="ai"
      title="Platform admin / AI kapcsolók"
      description="Okos pénzügyi eszközök modulokon belül."
      currentRoute="/admin/ai-features"
    />
  );
}
