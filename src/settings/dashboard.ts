import config from '@/config/config';
import { aiFeatureLabel } from '@/config/ai-features';

/**
 * Every widget id that may appear in a saved order. Ids stay listed
 * forever so old saved orders keep resolving; only the orderable
 * subset below is shown in settings and honoured by the page.
 * Alerts are fixed at the top, the AI summary is fixed (collapsed)
 * at the bottom, and the old primary/secondary metric strips no
 * longer exist — their figures live once in the KPI row, the
 * business card and the settlement panel.
 */
export const DASHBOARD_WIDGET_IDS = [
  'alerts',
  'ai_cfo',
  'primary_metrics',
  'secondary_metrics',
  'main_grid',
  'business_chart',
  'ai_briefing',
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

/** Sections whose relative order the user can still change. */
export const DASHBOARD_ORDERABLE_WIDGET_IDS = ['main_grid', 'business_chart'] as const;

export type DashboardSettings = {
  widget_order: DashboardWidgetId[];
};

export const DEFAULT_DASHBOARD_SETTINGS: DashboardSettings = {
  widget_order: [...DASHBOARD_ORDERABLE_WIDGET_IDS],
};

export const DASHBOARD_WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  alerts: 'Figyelmeztetések',
  ai_cfo: aiFeatureLabel('monthly_advisor'),
  primary_metrics: 'Fő mutatók',
  secondary_metrics: 'Másodlagos mutatók',
  main_grid: 'Közműfogyasztás és állampapír',
  business_chart: 'Vállalkozás',
  ai_briefing: aiFeatureLabel('weekly_report'),
};

type HouseholdLike = {
  dashboard_settings?: DashboardSettings;
  dashboardSettings?: DashboardSettings;
};

export function resolveDashboardSettings(household?: HouseholdLike | null): DashboardSettings {
  const raw = household?.dashboard_settings ?? household?.dashboardSettings;
  // Keep the saved relative order of the still-orderable sections;
  // fixed/removed ids and unknown ids are ignored, missing orderable
  // ids are appended. The config default only seeds the initial
  // relative order when nothing was saved.
  const saved = raw?.widget_order?.length
    ? raw.widget_order
    : (config.moduleDefaults.dashboard.widget_order as readonly string[]);
  const order: DashboardWidgetId[] = [];
  for (const id of saved) {
    if (
      (DASHBOARD_ORDERABLE_WIDGET_IDS as readonly string[]).includes(id) &&
      !order.includes(id as DashboardWidgetId)
    ) {
      order.push(id as DashboardWidgetId);
    }
  }
  for (const id of DASHBOARD_ORDERABLE_WIDGET_IDS) {
    if (!order.includes(id)) order.push(id);
  }

  return { widget_order: order };
}
