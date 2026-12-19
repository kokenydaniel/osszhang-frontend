'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bot, Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { utilitiesClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { UTILITIES_HOME_PATH } from '@/config/utility-routes';
import { UTILITY_SERVICE_LABELS } from '@/calculations/utility-services';
import { ServiceEditorModal } from '@/components/utilities/unified/service-editor-modal';
import { useMetersStore } from '@/stores/metersStore';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { useAuthStore } from '@/stores/useAuthStore';
import type { UtilityDocumentUsage, UtilityService } from '@/types/utilities';

/**
 * Services, tariff, weather location and the AI document allowance for
 * the unified Rezsi és közművek page. Editing reuses the same editor
 * as the page itself, so settings and page never diverge.
 */
export function UtilityServicesSettings() {
  const { user } = useAuthStore();
  const meters = useMetersStore((state) => state.meters);
  const bills = useUtilitiesStore((state) => state.bills);
  const [services, setServices] = useState<UtilityService[] | null>(null);
  const [usage, setUsage] = useState<UtilityDocumentUsage | null>(null);
  const [editing, setEditing] = useState<UtilityService | 'new' | null>(null);

  const refresh = async () => {
    const [servicesRes, usageRes] = await Promise.all([
      utilitiesClient.getServices({ silent: true }),
      utilitiesClient.getDocumentUsage({ silent: true }),
    ]);
    if (servicesRes && servicesRes[0] === StatusCodes.Http200) setServices(servicesRes[1].services);
    else setServices([]);
    if (usageRes && usageRes[0] === StatusCodes.Http200) setUsage(usageRes[1]);
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [servicesRes, usageRes] = await Promise.all([
        utilitiesClient.getServices({ silent: true }),
        utilitiesClient.getDocumentUsage({ silent: true }),
      ]);
      if (cancelled) return;
      if (servicesRes && servicesRes[0] === StatusCodes.Http200) setServices(servicesRes[1].services);
      else setServices([]);
      if (usageRes && usageRes[0] === StatusCodes.Http200) setUsage(usageRes[1]);
    })();
    void useUtilitiesStore.getState().fetch();
    if (user?.household?.id) void useMetersStore.getState().fetch(user.household.id);
    return () => {
      cancelled = true;
    };
    // Load once when the settings section mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-[13px] leading-relaxed text-[#5A6B84]">
        Egy szolgáltatás egy szerződést köt össze az óráival és számláival: tarifa, átalány,
        alapdíj, kedvezményes keret és árak, elszámolási mód, lakók száma és az időjáráshoz
        használt település itt állítható. Több ingatlanhoz külön szolgáltatás hozható létre.
      </p>
      {services == null ? (
        <p className="text-[13px] text-[#5A6B84]">Szolgáltatások betöltése…</p>
      ) : services.length === 0 ? (
        <p className="rounded-[10px] bg-[#F7F9FC] p-3.5 text-[13px] leading-relaxed text-[#43546E]">
          Még nincs szolgáltatás létrehozva. A meglévő számlák és órák összekötés nélkül is
          megjelennek a{' '}
          <Link href={UTILITIES_HOME_PATH} className="font-bold text-[#125E9F] underline-offset-2 hover:underline">
            Rezsi és közművek
          </Link>{' '}
          oldalon, ott köthetők össze.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-[#E8EEF6]">
          {services.map((service) => (
            <li key={service.id} className="flex min-w-0 items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sm text-[#13233B]">{service.name}</b>
                <span className="block truncate text-xs text-[#5A6B84]">
                  {[
                    UTILITY_SERVICE_LABELS[service.serviceType],
                    service.propertyLabel,
                    service.tariffName,
                    service.weatherLocationLabel ? `időjárás: ${service.weatherLocationLabel}` : null,
                    `${service.meterIds.length} óra · ${service.billIds.length} számla`,
                  ].filter(Boolean).join(' · ')}
                </span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 shrink-0 font-bold"
                aria-label={`${service.name} szolgáltatás szerkesztése`}
                onClick={() => setEditing(service)}
              >
                <Pencil size={14} aria-hidden /> Szerkesztés
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" className="min-h-11 font-bold" onClick={() => setEditing('new')}>
          <Plus size={15} aria-hidden /> Új szolgáltatás
        </Button>
        <Link
          href={UTILITIES_HOME_PATH}
          className="inline-flex min-h-11 items-center rounded-[9px] px-3 text-[13px] font-bold text-[#125E9F] underline-offset-2 hover:underline"
        >
          Rezsi és közművek megnyitása
        </Link>
      </div>
      <p className="inline-flex items-start gap-2 rounded-[10px] bg-[#F7F9FC] p-3.5 text-[13px] leading-relaxed text-[#43546E]">
        <Bot size={16} aria-hidden className="mt-0.5 shrink-0 text-[#125E9F]" />
        <span>
          {usage
            ? usage.configured
              ? `AI dokumentum-felismerés ebben a hónapban: ${usage.used}/${usage.limit} felhasználva, ${usage.remaining} maradt. A keret elfogyása után a kézi rögzítés továbbra is működik.`
              : 'Az AI dokumentum-felismerés nincs beállítva; a kézi rögzítés mindig elérhető.'
            : 'Az AI-keret betöltése folyamatban van.'}{' '}
          Az ügynök teendőiről szóló értesítés a Profil → Értesítések alatt, a „Rezsi és
          közművek — számlák” kapcsolóval állítható.
        </span>
      </p>
      {editing ? (
        <ServiceEditorModal
          open
          service={editing === 'new' ? null : editing}
          initialType={editing === 'new' ? 'gas' : editing.serviceType}
          meters={meters}
          bills={bills}
          preselectedMeterIds={editing === 'new' ? [] : editing.meterIds}
          preselectedBillIds={editing === 'new' ? [] : editing.billIds}
          onClose={() => setEditing(null)}
          onSaved={() => void refresh()}
          onDeleted={() => void refresh()}
        />
      ) : null}
    </div>
  );
}
