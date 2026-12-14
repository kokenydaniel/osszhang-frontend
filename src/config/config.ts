import { moduleDefaults } from '@/config/moduleDefaults';
import { subscriptionConfig } from '@/config/subscription';

const config = {
  branding: {
    appName: 'Összhang',
    tagline: 'Pénzügyek, összhangban.',
    description:
      'Bevételek, kiadások, rezsi, megtakarítások és tartozások — egyetlen letisztult, modern felületen.',
    legacyAppNames: ['Aura', 'PénzPilot', 'PenzPilot'] as const,
  },

  security: {
    // Must match the backend password policy (registration + password change).
    minPasswordLength: 12,
  },

  dates: {
    api: 'YYYY-MM-DD',
    display: 'YYYY.MM.DD',
    displayLong: 'YYYY. MM. DD.',
  },

  modules: {
    ids: ['budget', 'savings', 'debts', 'utilities', 'meters', 'business', 'pocket_money', 'insurance', 'rental', 'receivables', 'travel_planner'] as const,
    labels: {
      budget: 'Költségvetés',
      savings: 'Megtakarítás',
      debts: 'Tartozások',
      utilities: 'Rezsi',
      meters: 'Közműórák',
      business: 'Vállalkozás',
      pocket_money: 'Zsebpénz',
      insurance: 'Biztosítások',
      rental: 'Bérbeadás',
      receivables: 'Kintlévőség',
      travel_planner: 'Utazástervező',
    },
    householdFlags: {
      budget: ['budget_enabled', 'budgetEnabled'] as const,
      savings: ['savings_enabled', 'savingsEnabled'] as const,
      debts: ['debts_enabled', 'debtsEnabled'] as const,
      utilities: ['utilities_enabled', 'utilitiesEnabled'] as const,
      meters: ['meters_enabled', 'metersEnabled'] as const,
      business: ['business_enabled', 'businessEnabled'] as const,
      pocket_money: ['pocket_money_enabled', 'pocketMoneyEnabled'] as const,
      insurance: ['insurance_enabled', 'insuranceEnabled'] as const,
      rental: ['rental_enabled', 'rentalEnabled'] as const,
      receivables: ['receivables_enabled', 'receivablesEnabled'] as const,
      travel_planner: ['travel_planner_enabled', 'travelPlannerEnabled'] as const,
    },
  },

  exchangeRates: {
    fallback: {
      USD: 365,
      EUR: 395,
      BTC: 24000000,
      ETH: 1200000,
      HUF: 1,
    },
  },

  pagination: {
    adminUsersPerPage: 25,
  },

  storage: {

    legacyPreferencesKey: 'osszhang-preferences',
  },

  moduleDefaults,
  subscription: subscriptionConfig,
} as const;

export default config;

export type AppConfig = typeof config;
export type ModuleId = (typeof config.modules.ids)[number];
