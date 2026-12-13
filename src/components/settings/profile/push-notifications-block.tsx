'use client';

import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  CreditCard,
  Gauge,
  Info,
  Loader2,
  ReceiptText,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { SettingsBlock } from '@/components/settings/blocks/settings-block';
import { pushNotificationsClient } from '@/lib/api-client';
import {
  getExistingPushSubscription,
  getPushBrowserState,
  pushSubscriptionToPayload,
  requestPushPermission,
  subscribeToPush,
  type PushBrowserState,
} from '@/helpers/push-notifications';
import type {
  PushNotificationCategory,
  PushNotificationConfig,
  PushNotificationPreferences,
} from '@/types/push-notifications';

type BusyAction = 'enable' | 'disable' | 'test' | 'preferences' | 'refresh' | null;
type MessageKind = 'success' | 'error' | 'info';
type CategoryDraft = Record<PushNotificationCategory, boolean>;

const CATEGORIES: {
  key: PushNotificationCategory;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    key: 'utilities',
    label: 'Rezsi',
    description: 'Közelgő és lejárt rezsiszámlák',
    icon: ReceiptText,
  },
  {
    key: 'meters',
    label: 'Közműórák',
    description: 'Emlékeztető az óraállások rögzítésére',
    icon: Gauge,
  },
  {
    key: 'debts',
    label: 'Tartozások',
    description: 'Közelgő törlesztési határidők',
    icon: CreditCard,
  },
  {
    key: 'insurance',
    label: 'Biztosítások',
    description: 'Közelgő díjfizetési határidők',
    icon: ShieldCheck,
  },
];

const ALL_CATEGORIES_ON: CategoryDraft = {
  utilities: true,
  meters: true,
  debts: true,
  insurance: true,
};

function draftFromPreferences(preferences: PushNotificationPreferences): CategoryDraft {
  const draft: CategoryDraft = {
    utilities: preferences.utilities,
    meters: preferences.meters,
    debts: preferences.debts,
    insurance: preferences.insurance,
  };
  // Fresh account (never configured): preselect everything so enabling is
  // one tap. Notifications themselves stay off until the user enables them.
  if (!preferences.enabled && !Object.values(draft).some(Boolean)) {
    return { ...ALL_CATEGORIES_ON };
  }
  return draft;
}

type StatusBanner = {
  tone: 'success' | 'warning' | 'error' | 'info';
  icon: LucideIcon;
  title: string;
  description: string;
};

const BANNER_TONES: Record<StatusBanner['tone'], string> = {
  success: 'border-emerald-500/30 bg-emerald-500/[0.07] text-emerald-700 dark:text-emerald-400',
  warning: 'border-amber-500/30 bg-amber-500/[0.07] text-amber-700 dark:text-amber-400',
  error: 'border-destructive/30 bg-destructive/[0.06] text-destructive',
  info: 'border-primary/20 bg-primary/5 text-primary',
};

export function PushNotificationsBlock() {
  const [browser, setBrowser] = useState<PushBrowserState | null>(null);
  const [config, setConfig] = useState<PushNotificationConfig | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [browserEndpoint, setBrowserEndpoint] = useState<string | null>(null);
  const [draft, setDraft] = useState<CategoryDraft>({ ...ALL_CATEGORIES_ON });
  const [busy, setBusy] = useState<BusyAction>(null);
  const [message, setMessage] = useState<{ kind: MessageKind; text: string } | null>(null);

  const refreshBrowserState = useCallback(async () => {
    setBrowser(getPushBrowserState());
    try {
      const subscription = await getExistingPushSubscription();
      setBrowserEndpoint(subscription?.endpoint ?? null);
    } catch {
      setBrowserEndpoint(null);
    }
  }, []);

  const hasConfigRef = useRef(false);

  const load = useCallback(async () => {
    const [, result] = await pushNotificationsClient.getConfig();
    await refreshBrowserState();
    if (result.success) {
      hasConfigRef.current = true;
      setConfig(result.data);
      setDraft(draftFromPreferences(result.data.preferences));
      setLoadState('ready');
      setLoadError(null);
    } else if (!hasConfigRef.current) {
      setLoadState('error');
      setLoadError(result.message);
    } else {
      setMessage({ kind: 'error', text: result.message });
    }
  }, [refreshBrowserState]);

  useEffect(() => {
    // Initial data load for this settings block (config + device state).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // Returning from the iOS Settings app / browser site settings should
  // reflect a changed permission without a manual reload.
  useEffect(() => {
    const onFocus = () => {
      void refreshBrowserState();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refreshBrowserState]);

  const preferences = config?.preferences ?? null;
  const configured = Boolean(config?.configured && config.vapidPublicKey);
  const subscribedHere = browserEndpoint !== null;
  const subscriptionCount = config?.subscriptionCount ?? 0;
  const backendHasSubscription = subscriptionCount > 0;
  const permission = browser?.permission ?? 'unsupported';
  const needsRepair = subscribedHere && loadState === 'ready' && !backendHasSubscription;
  const activeHere =
    subscribedHere && backendHasSubscription && Boolean(preferences?.enabled) && permission === 'granted';
  const subscribedButDisabled =
    subscribedHere && backendHasSubscription && preferences !== null && !preferences.enabled;
  const enabledElsewhere = !subscribedHere && Boolean(preferences?.enabled);
  const anyCategorySelected = Object.values(draft).some(Boolean);
  const isBusy = busy !== null;

  const canEnable =
    loadState === 'ready' &&
    configured &&
    Boolean(browser?.supported) &&
    Boolean(browser?.secureContext) &&
    !browser?.needsInstall &&
    permission !== 'denied' &&
    permission !== 'unsupported' &&
    !activeHere &&
    anyCategorySelected &&
    !isBusy;

  const canTest = activeHere && configured && !isBusy;
  const canDisable = subscribedHere && !isBusy;

  const togglesDisabled =
    isBusy ||
    loadState !== 'ready' ||
    !configured ||
    !browser?.supported ||
    Boolean(browser?.needsInstall);

  const handleRefresh = async () => {
    setBusy('refresh');
    setMessage(null);
    if (loadState === 'error') setLoadState('loading');
    try {
      await load();
    } finally {
      setBusy(null);
    }
  };

  const handleCategoryToggle = async (category: PushNotificationCategory, checked: boolean) => {
    if (!preferences || isBusy) return;
    const nextDraft = { ...draft, [category]: checked };

    // Before enabling on any device the toggles are just a local selection
    // that is saved together with the enable action.
    const savesImmediately = preferences.enabled || (subscribedHere && backendHasSubscription);
    if (!savesImmediately) {
      setDraft(nextDraft);
      setMessage(null);
      return;
    }

    if (preferences.enabled && !Object.values(nextDraft).some(Boolean)) {
      setMessage({
        kind: 'info',
        text: 'Legalább egy kategóriának bekapcsolva kell maradnia. Ha egyáltalán nem szeretnél értesítést, kapcsold ki ezen az eszközön.',
      });
      return;
    }

    const previousDraft = draft;
    setDraft(nextDraft);
    setBusy('preferences');
    setMessage(null);
    const [, result] = await pushNotificationsClient.updatePreferences({
      enabled: preferences.enabled,
      ...nextDraft,
    });
    setBusy(null);
    if (result.success) {
      setConfig((current) =>
        current ? { ...current, preferences: result.data } : current,
      );
      setMessage({ kind: 'success', text: 'Értesítési kategóriák mentve.' });
    } else {
      setDraft(previousDraft);
      setMessage({ kind: 'error', text: result.message });
    }
  };

  const handleEnable = async () => {
    if (!config?.vapidPublicKey || isBusy) return;
    setBusy('enable');
    setMessage(null);

    try {
      // Permission first, straight from the user gesture, using the config
      // loaded with the settings page — no prompt ever appears on page load.
      let currentPermission = permission;
      if (currentPermission === 'default') {
        currentPermission = await requestPushPermission();
        setBrowser(getPushBrowserState());
      }
      if (currentPermission === 'denied') {
        setMessage({
          kind: 'error',
          text: browser?.isIos
            ? 'Az értesítések le vannak tiltva. iPhone-on a Beállítások → Értesítések → Összhang menüben engedélyezheted őket, majd térj vissza ide.'
            : 'Az értesítések le vannak tiltva. A böngésző webhelybeállításaiban engedélyezd az értesítéseket ehhez az oldalhoz, majd próbáld újra.',
        });
        return;
      }
      if (currentPermission !== 'granted') {
        setMessage({
          kind: 'info',
          text: 'Az engedély megadása nélkül nem tudunk értesítést küldeni. Ha szeretnéd, nyomd meg újra a bekapcsolás gombot.',
        });
        return;
      }

      const previousEndpoint = browserEndpoint;
      let subscription: PushSubscription;
      try {
        subscription = await subscribeToPush(config.vapidPublicKey);
      } catch (err) {
        console.error('Push subscription failed', err);
        setMessage({
          kind: 'error',
          text:
            err instanceof DOMException && err.name === 'NotAllowedError'
              ? 'A böngésző nem engedélyezte a feliratkozást. Ellenőrizd az értesítési engedélyt, majd próbáld újra.'
              : 'A böngésző nem tudta létrehozni a feliratkozást ezen az eszközön. Próbáld újra később.',
        });
        return;
      }
      setBrowserEndpoint(subscription.endpoint);

      const isNewSubscription = subscription.endpoint !== previousEndpoint;
      const rollbackBrowserSubscription = async () => {
        if (!isNewSubscription) return;
        try {
          await subscription.unsubscribe();
          setBrowserEndpoint(null);
        } catch {
          // Keep the endpoint visible so the user can disable it manually.
        }
      };

      const payload = pushSubscriptionToPayload(subscription);
      if (!payload) {
        await rollbackBrowserSubscription();
        setMessage({
          kind: 'error',
          text: 'A böngésző hiányos feliratkozási adatot adott. Próbáld újra később.',
        });
        return;
      }

      const [, createResult] = await pushNotificationsClient.createSubscription(payload);
      if (!createResult.success) {
        await rollbackBrowserSubscription();
        setMessage({
          kind: 'error',
          text: isNewSubscription
            ? `${createResult.message} Az eszköz feliratkozását visszavontuk, semmi nem maradt félbe.`
            : `${createResult.message} Próbáld újra a javítást.`,
        });
        return;
      }

      const [, preferencesResult] = await pushNotificationsClient.updatePreferences({
        enabled: true,
        ...draft,
      });
      if (!preferencesResult.success) {
        // The device is registered but notifications stay off server-side
        // until the preferences save succeeds; the button below retries it.
        setConfig((current) =>
          current
            ? {
                ...current,
                preferences: createResult.data.preferences,
                subscriptionCount:
                  createResult.data.subscriptionCount ?? Math.max(1, current.subscriptionCount),
              }
            : current,
        );
        setMessage({
          kind: 'error',
          text: `Az eszköz regisztrálva van, de a bekapcsolás mentése nem sikerült: ${preferencesResult.message} Nyomd meg újra a „Bekapcsolás befejezése” gombot.`,
        });
        return;
      }

      // Authoritative state from the server; fall back to the responses
      // we already have if the refresh fails.
      const [, configResult] = await pushNotificationsClient.getConfig();
      if (configResult.success) {
        setConfig(configResult.data);
        setDraft(draftFromPreferences(configResult.data.preferences));
      } else {
        setConfig((current) =>
          current
            ? {
                ...current,
                preferences: preferencesResult.data,
                subscriptionCount:
                  createResult.data.subscriptionCount ?? Math.max(1, current.subscriptionCount),
              }
            : current,
        );
      }
      setBrowser(getPushBrowserState());
      setMessage({
        kind: 'success',
        text: 'Push értesítések bekapcsolva ezen az eszközön. Küldhetsz egy tesztértesítést is.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleDisable = async () => {
    if (!subscribedHere || isBusy) return;
    setBusy('disable');
    setMessage(null);

    try {
      const subscription = await getExistingPushSubscription().catch(() => null);
      const endpoint = subscription?.endpoint ?? browserEndpoint;
      if (!endpoint) {
        setBrowserEndpoint(null);
        return;
      }

      let remainingCount: number | null = subscriptionCount;
      let serverPreferences = preferences;

      // In the repair state the server does not know this endpoint, so
      // there is nothing to delete server-side.
      if (backendHasSubscription) {
        const [, deleteResult] = await pushNotificationsClient.deleteSubscription(endpoint);
        if (!deleteResult.success) {
          setMessage({ kind: 'error', text: deleteResult.message });
          return;
        }
        remainingCount = deleteResult.data.subscriptionCount;
        if (remainingCount !== null) {
          serverPreferences = deleteResult.data.preferences;
        } else {
          const [, configResult] = await pushNotificationsClient.getConfig();
          if (configResult.success) {
            setConfig(configResult.data);
            remainingCount = configResult.data.subscriptionCount;
            serverPreferences = configResult.data.preferences;
          }
        }
      } else {
        remainingCount = 0;
      }

      let browserUnsubscribed = true;
      if (subscription) {
        try {
          browserUnsubscribed = await subscription.unsubscribe();
        } catch {
          browserUnsubscribed = false;
        }
      }
      if (browserUnsubscribed) {
        setBrowserEndpoint(null);
      }

      // Last device gone: also switch the account-level preference off so
      // the state is unambiguous. Categories are preserved for re-enabling.
      let preferencesWarning: string | null = null;
      if (remainingCount === 0 && serverPreferences?.enabled) {
        const [, preferencesResult] = await pushNotificationsClient.updatePreferences({
          enabled: false,
          utilities: serverPreferences.utilities,
          meters: serverPreferences.meters,
          debts: serverPreferences.debts,
          insurance: serverPreferences.insurance,
        });
        if (preferencesResult.success) {
          serverPreferences = preferencesResult.data;
        } else {
          preferencesWarning = preferencesResult.message;
        }
      }

      setConfig((current) =>
        current
          ? {
              ...current,
              preferences: serverPreferences ?? current.preferences,
              subscriptionCount: remainingCount ?? current.subscriptionCount,
            }
          : current,
      );

      if (!browserUnsubscribed) {
        setMessage({
          kind: 'error',
          text: 'A szerveren leiratkoztattuk ezt az eszközt, de a böngészőben nem sikerült megszüntetni a feliratkozást. Értesítést már nem kapsz; próbáld újra a kikapcsolást.',
        });
      } else if (preferencesWarning) {
        setMessage({
          kind: 'error',
          text: `Ezen az eszközön kikapcsoltuk az értesítéseket, de a fiókszintű beállítás mentése nem sikerült: ${preferencesWarning}`,
        });
      } else if (remainingCount !== null && remainingCount > 0) {
        setMessage({
          kind: 'success',
          text: `Ezen az eszközön kikapcsolva. További ${remainingCount} eszközön még aktív marad.`,
        });
      } else {
        setMessage({
          kind: 'success',
          text: 'Push értesítések kikapcsolva ezen az eszközön.',
        });
      }
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    if (!canTest) return;
    setBusy('test');
    setMessage(null);
    try {
      const [, result] = await pushNotificationsClient.sendTest();
      if (!result.success) {
        setMessage({ kind: 'error', text: result.message });
        return;
      }
      const { sent, failed, message: serverMessage } = result.data;
      if (sent !== null && sent > 0) {
        setMessage({
          kind: 'success',
          text:
            failed !== null && failed > 0
              ? `Tesztértesítés elküldve ${sent} eszközre (${failed} eszközre nem sikerült).`
              : `Tesztértesítés elküldve ${sent} eszközre.`,
        });
      } else if (sent === 0) {
        setMessage({
          kind: 'error',
          text: 'A szerver egyetlen eszközre sem tudta elküldeni a tesztértesítést. Próbáld meg a feliratkozás javítását a kikapcsolás, majd újbóli bekapcsolás segítségével.',
        });
      } else {
        setMessage({
          kind: 'success',
          text: serverMessage ?? 'Tesztértesítés elküldve.',
        });
      }
    } finally {
      setBusy(null);
    }
  };

  const banner = ((): StatusBanner | null => {
    if (!browser || loadState === 'loading') {
      return {
        tone: 'info',
        icon: Loader2,
        title: 'Állapot ellenőrzése…',
        description: 'Betöltjük az értesítési beállításokat és ennek az eszköznek az állapotát.',
      };
    }
    if (browser.needsInstall) {
      return {
        tone: 'warning',
        icon: Smartphone,
        title: browser.isIos
          ? 'Telepítsd az appot a kezdőképernyőre'
          : 'Telepítsd az appot a Dockra',
        description: browser.isIos
          ? 'iPhone-on és iPaden a push értesítések csak a kezdőképernyőre telepített Összhang appban működnek. Safari-ban koppints a Megosztás gombra, válaszd a „Főképernyőhöz adás” lehetőséget, majd nyisd meg az appot a kezdőképernyőről, és ott kapcsold be az értesítéseket.'
          : 'Safari-ban a push értesítések csak a Dockra telepített Összhang appban működnek. Válaszd a Fájl → Hozzáadás a Dockhoz lehetőséget, majd nyisd meg az appot a Dockról, és ott kapcsold be az értesítéseket.',
      };
    }
    if (!browser.secureContext) {
      return {
        tone: 'error',
        icon: BellOff,
        title: 'Biztonságos kapcsolat szükséges',
        description:
          'Push értesítés csak HTTPS-kapcsolaton keresztül működik. Nyisd meg az Összhangot a biztonságos címen.',
      };
    }
    if (!browser.supported) {
      return {
        tone: 'error',
        icon: BellOff,
        title: 'Ez a böngésző nem támogatja a push értesítéseket',
        description:
          'Próbáld meg egy friss Chrome, Edge vagy Firefox böngészőben, vagy a kezdőképernyőre telepített alkalmazásban.',
      };
    }
    if (loadState === 'error') {
      return {
        tone: 'error',
        icon: AlertTriangle,
        title: 'Nem sikerült betölteni a beállításokat',
        description: loadError ?? 'Próbáld újra később.',
      };
    }
    if (!configured) {
      return {
        tone: 'warning',
        icon: Info,
        title: 'A push értesítések még nincsenek bekapcsolva a szerveren',
        description:
          'Ez nem ennek az eszköznek a hibája: a szolgáltatás szerveroldali beállítása hiányzik. Amint elérhető lesz, itt tudod majd bekapcsolni.',
      };
    }
    if (permission === 'denied') {
      return {
        tone: 'error',
        icon: BellOff,
        title: 'Az értesítések le vannak tiltva',
        description: browser.isIos
          ? 'iPhone-on a Beállítások → Értesítések → Összhang menüben kapcsold be az „Értesítések engedélyezése” lehetőséget, majd térj vissza ide.'
          : 'A böngésző webhelybeállításaiban engedélyezd az értesítéseket ehhez az oldalhoz, majd frissítsd az állapotot.',
      };
    }
    if (needsRepair) {
      return {
        tone: 'warning',
        icon: AlertTriangle,
        title: 'A feliratkozás javításra szorul',
        description:
          'Ez az eszköz fel van iratkozva a böngészőben, de a szerver nem ismeri ezt a feliratkozást, így értesítést nem kapsz. A javítás gombbal újra regisztráljuk az eszközt.',
      };
    }
    if (activeHere) {
      return {
        tone: 'success',
        icon: CheckCircle2,
        title: 'Aktív ezen az eszközön',
        description:
          subscriptionCount > 1
            ? `Összesen ${subscriptionCount} eszközön aktív. A kategóriákat lent módosíthatod.`
            : 'A kategóriákat lent módosíthatod, vagy küldhetsz egy tesztértesítést.',
      };
    }
    if (subscribedButDisabled) {
      return {
        tone: 'warning',
        icon: AlertTriangle,
        title: 'Regisztrálva, de nincs bekapcsolva',
        description:
          'Ez az eszköz szerepel a szerveren, de az értesítések jelenleg ki vannak kapcsolva. A bekapcsolás befejezésével aktiválhatod.',
      };
    }
    if (enabledElsewhere) {
      return {
        tone: 'info',
        icon: Info,
        title:
          subscriptionCount > 0 ? 'Másik eszközön már aktív' : 'Bekapcsolva, de nincs feliratkozott eszköz',
        description:
          subscriptionCount > 0
            ? `Az értesítések ${subscriptionCount} eszközön aktívak, ezen az eszközön viszont még nincsenek bekapcsolva.`
            : 'Az értesítések be vannak kapcsolva a fiókodban, de jelenleg egyetlen eszköz sincs feliratkozva. Kapcsold be ezen az eszközön.',
      };
    }
    if (permission === 'granted') {
      return {
        tone: 'info',
        icon: Info,
        title: 'Engedély megadva, feliratkozás még nincs',
        description: 'Ezen az eszközön még nincsenek bekapcsolva az értesítések.',
      };
    }
    return {
      tone: 'info',
      icon: Info,
      title: 'Ezen az eszközön még nincs bekapcsolva',
      description:
        'Alapértelmezetten ki van kapcsolva. A bekapcsoláskor a böngésző engedélyt fog kérni az értesítésekhez.',
    };
  })();

  const showInteractiveArea =
    browser !== null &&
    browser.supported &&
    browser.secureContext &&
    !browser.needsInstall &&
    loadState === 'ready';

  const enableLabel = needsRepair
    ? 'Feliratkozás javítása'
    : subscribedButDisabled
      ? 'Bekapcsolás befejezése'
      : enabledElsewhere
        ? 'Bekapcsolás ezen az eszközön is'
        : 'Bekapcsolás ezen az eszközön';

  return (
    <SettingsBlock
      title="Push értesítések ezen az eszközön"
      description="Rövid emlékeztetők a közelgő határidőkről, csak ezen az eszközön bekapcsolva."
      icon={Bell}
      toneClassName="bg-primary/10 text-primary"
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground leading-relaxed">
          Naponta egyszer, reggel kb. 8 órakor küldünk egy rövid összefoglalót a
          kiválasztott kategóriák közelgő határidőiről. Az értesítésben nem
          szerepel összeg vagy más érzékeny pénzügyi adat — a részletek csak
          bejelentkezés után, az appban láthatók.
        </p>

        {banner && (
          <div
            role={banner.tone === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={classNames(
              'flex items-start gap-3 rounded-lg border px-4 py-3',
              BANNER_TONES[banner.tone],
            )}
          >
            <banner.icon
              size={17}
              aria-hidden
              className={classNames('mt-0.5 shrink-0', banner.icon === Loader2 && 'animate-spin')}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{banner.title}</p>
              <p className="text-sm leading-relaxed opacity-90">{banner.description}</p>
              {loadState === 'error' && browser?.supported && !browser.needsInstall && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  loading={busy === 'refresh'}
                  onClick={() => void handleRefresh()}
                >
                  <RefreshCw size={13} aria-hidden /> Újrapróbálás
                </Button>
              )}
            </div>
          </div>
        )}

        {message && (
          <p
            role={message.kind === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={classNames(
              'text-sm leading-relaxed',
              message.kind === 'success' && 'text-emerald-700 dark:text-emerald-400',
              message.kind === 'error' && 'text-destructive',
              message.kind === 'info' && 'text-muted-foreground',
            )}
          >
            {message.text}
          </p>
        )}

        {showInteractiveArea && (
          <>
            <fieldset className="flex flex-col gap-1" disabled={togglesDisabled}>
              <legend className="text-sm font-medium text-foreground pb-2">
                Miről kérsz emlékeztetőt?
              </legend>
              {CATEGORIES.map((category) => {
                const switchId = `push-category-${category.key}`;
                return (
                  <div
                    key={category.key}
                    className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/40"
                  >
                    <category.icon size={17} aria-hidden className="shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <label htmlFor={switchId} className="block text-sm font-medium cursor-pointer">
                        {category.label}
                      </label>
                      <p className="text-xs text-muted-foreground">{category.description}</p>
                    </div>
                    <Switch
                      id={switchId}
                      aria-label={`${category.label} értesítések`}
                      checked={draft[category.key]}
                      disabled={togglesDisabled}
                      onCheckedChange={(checked) => void handleCategoryToggle(category.key, checked)}
                    />
                  </div>
                );
              })}
            </fieldset>

            {!anyCategorySelected && !activeHere && (
              <p className="text-xs text-muted-foreground">
                Válassz legalább egy kategóriát a bekapcsoláshoz.
              </p>
            )}
            {busy === 'preferences' && (
              <p role="status" className="text-xs text-muted-foreground">
                Kategóriák mentése…
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!activeHere && (
                <Button
                  type="button"
                  disabled={!canEnable}
                  loading={busy === 'enable'}
                  onClick={() => void handleEnable()}
                >
                  <BellRing size={14} aria-hidden />
                  {busy === 'enable' ? 'Bekapcsolás…' : enableLabel}
                </Button>
              )}
              {canTest || busy === 'test' ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canTest}
                  loading={busy === 'test'}
                  onClick={() => void handleTest()}
                >
                  <Send size={14} aria-hidden />
                  {busy === 'test' ? 'Küldés…' : 'Tesztértesítés küldése'}
                </Button>
              ) : null}
              {subscribedHere && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canDisable}
                  loading={busy === 'disable'}
                  onClick={() => void handleDisable()}
                >
                  <BellOff size={14} aria-hidden />
                  {busy === 'disable' ? 'Kikapcsolás…' : 'Kikapcsolás ezen az eszközön'}
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                aria-label="Értesítési állapot frissítése"
                onClick={() => void handleRefresh()}
              >
                <RefreshCw
                  size={14}
                  aria-hidden
                  className={busy === 'refresh' ? 'animate-spin' : undefined}
                />
                Állapot frissítése
              </Button>
            </div>
          </>
        )}
      </div>
    </SettingsBlock>
  );
}
