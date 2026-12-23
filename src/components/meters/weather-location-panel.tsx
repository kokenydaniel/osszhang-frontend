'use client';

import { useMemo, useState } from 'react';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { utilitiesClient } from '@/lib/api-client';
import type { Meter } from '@/types';
import type { WeatherLocationResult } from '@/types/utilities';

interface PropertyLocation {
  propertyLabel: string;
  locationLabel: string | null;
  configured: boolean;
}

/**
 * Időjárási hely ingatlanonként. Országos átlagot nem használunk:
 * hely nélkül nincs időjárás-sor, csak ez a beállítási lehetőség.
 * A helylekérés kizárólag gombnyomásra, böngészőengedéllyel történik,
 * és csak 2 tizedesre durvított koordináta kerül mentésre.
 */
export function WeatherLocationPanel({
  meters,
  isReader,
  onSaved,
}: {
  meters: Meter[];
  isReader: boolean;
  onSaved: (propertyLabel: string, label: string | null) => void;
}) {
  const properties = useMemo<PropertyLocation[]>(() => {
    const byProperty = new Map<string, PropertyLocation>();
    for (const meter of meters) {
      const propertyLabel = (meter.location ?? '').trim() || 'Nincs helyszín';
      const existing = byProperty.get(propertyLabel);
      const configured = meter.weatherLatitude != null && meter.weatherLongitude != null;
      if (!existing) {
        byProperty.set(propertyLabel, {
          propertyLabel,
          locationLabel: configured ? meter.weatherLocationLabel ?? 'Beállított hely' : null,
          configured,
        });
      } else if (configured && !existing.configured) {
        existing.configured = true;
        existing.locationLabel = meter.weatherLocationLabel ?? 'Beállított hely';
      }
    }
    return [...byProperty.values()];
  }, [meters]);

  const [savedLabels, setSavedLabels] = useState<Record<string, string>>({});
  const [manualFor, setManualFor] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<WeatherLocationResult[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (properties.length === 0) return null;

  const save = async (
    propertyLabel: string,
    label: string,
    latitude: number,
    longitude: number,
  ) => {
    setBusy(propertyLabel);
    setMessage(null);
    const roundedLat = Math.round(latitude * 100) / 100;
    const roundedLon = Math.round(longitude * 100) / 100;
    const res = await utilitiesClient.updateWeatherLocation({
      propertyLabel,
      weatherLocationLabel: label,
      weatherLatitude: roundedLat,
      weatherLongitude: roundedLon,
    });
    setBusy(null);
    if (!res) {
      setMessage('A hely mentése nem sikerült. Próbáld újra.');
      return;
    }
    setSavedLabels((prev) => ({ ...prev, [propertyLabel]: label }));
    setManualFor(null);
    setResults([]);
    setQuery('');
    setMessage(`${propertyLabel}: időjárási hely mentve (${label}).`);
    onSaved(propertyLabel, label);
  };

  const locate = (propertyLabel: string) => {
    setMessage(null);
    if (!('geolocation' in navigator)) {
      setMessage('Ez a böngésző nem tud helyet lekérni. Add meg a települést kézzel.');
      return;
    }
    setBusy(propertyLabel);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void save(
          propertyLabel,
          'Lekért hely környéke',
          position.coords.latitude,
          position.coords.longitude,
        );
      },
      () => {
        setBusy(null);
        setMessage('A helylekérés nem engedélyezett vagy nem sikerült. Add meg a települést kézzel.');
      },
      { timeout: 15000, maximumAge: 600000 },
    );
  };

  const search = async () => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setMessage('Írj be legalább 2 betűt a település nevéből.');
      return;
    }
    setBusy('search');
    setMessage(null);
    const res = await utilitiesClient.searchWeatherLocations(trimmed);
    setBusy(null);
    if (!res) {
      setResults([]);
      setMessage('A településkeresés most nem elérhető.');
      return;
    }
    const locations = (res[1] as { locations: WeatherLocationResult[] }).locations;
    setResults(locations);
    if (locations.length === 0) {
      setMessage('Nincs találat erre a településre.');
    }
  };

  return (
    <section
      aria-label="Időjárási hely"
      className="min-w-0 rounded-[12px] border border-[#D9E2EF] bg-white px-3.5 py-3"
    >
      <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#13233B]">
        <MapPin size={15} className="shrink-0 text-[#125E9F]" aria-hidden />
        Időjárási hely
      </h3>
      <p className="mt-1 text-[13px] leading-snug text-[#5A7188]">
        A havi fogyasztás mellé helyi időjárást mutatunk. Országos átlagot nem használunk,
        mert az félrevezető lehet. Pontos címet nem tárolunk, csak durva koordinátát.
      </p>

      <ul className="mt-2 flex flex-col">
        {properties.map((property) => {
          const savedLabel = savedLabels[property.propertyLabel];
          const configured = property.configured || savedLabel != null;
          const locationLabel = savedLabel ?? property.locationLabel;
          return (
            <li
              key={property.propertyLabel}
              className="min-w-0 border-b border-[#EEF2F8] py-2.5 last:border-0"
            >
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                <p className="min-w-0 flex-1 text-[13px] leading-snug text-[#40596F]">
                  <b className="text-[#13233B]">{property.propertyLabel}</b>
                  {' · '}
                  {configured
                    ? `beállítva: ${locationLabel ?? 'Beállított hely'}`
                    : 'még nincs beállítva'}
                </p>
                {!isReader ? (
                  <span className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      className="min-h-11 font-bold max-lg:whitespace-nowrap max-lg:px-2 max-sm:text-[13px]"
                      disabled={busy !== null}
                      onClick={() => locate(property.propertyLabel)}
                    >
                      <LocateFixed size={15} aria-hidden /> Hely lekérése
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="min-h-11 font-bold max-lg:whitespace-nowrap max-lg:px-2 max-sm:text-[13px]"
                      disabled={busy !== null}
                      aria-expanded={manualFor === property.propertyLabel}
                      onClick={() => {
                        setManualFor((current) =>
                          current === property.propertyLabel ? null : property.propertyLabel,
                        );
                        setResults([]);
                        setMessage(null);
                      }}
                    >
                      Település megadása
                    </Button>
                  </span>
                ) : null}
              </div>

              {manualFor === property.propertyLabel && !isReader ? (
                <div className="mt-2 min-w-0">
                  <div className="flex min-w-0 gap-2">
                    <Input
                      type="search"
                      aria-label={`Település neve (${property.propertyLabel})`}
                      className="min-h-11 min-w-0 flex-1"
                      placeholder="Település neve"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void search();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="min-h-11 shrink-0 font-bold"
                      disabled={busy !== null}
                      onClick={() => void search()}
                    >
                      <Search size={15} aria-hidden /> Keresés
                    </Button>
                  </div>
                  {results.length > 0 ? (
                    <ul className="mt-2 flex flex-col" aria-label="Település találatok">
                      {results.map((result) => (
                        <li key={`${result.label}-${result.latitude}-${result.longitude}`}>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() =>
                              void save(
                                property.propertyLabel,
                                result.label,
                                result.latitude,
                                result.longitude,
                              )
                            }
                            className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[8px] px-2 text-left text-sm font-medium text-[#13233B] hover:bg-[#EEF4FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#125E9F]/50"
                          >
                            <MapPin size={14} className="shrink-0 text-[#125E9F]" aria-hidden />
                            <span className="min-w-0 break-words">{result.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {message ? (
        <p role="status" className="mt-1 text-[13px] leading-snug text-[#40596F]">
          {message}
        </p>
      ) : null}
      <p className="mt-1 text-xs leading-snug text-[#5A7188]">
        Forrás:{' '}
        <a
          href="https://open-meteo.com/"
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-[#125E9F] underline-offset-2 hover:underline"
        >
          Open-Meteo
        </a>
        . A helylekérés csak a gomb megnyomására történik, a böngésző engedélyével.
      </p>
    </section>
  );
}
