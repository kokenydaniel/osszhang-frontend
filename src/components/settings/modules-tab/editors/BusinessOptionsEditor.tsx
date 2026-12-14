'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { OrderStatusToneSelect } from '@/components/ui/OrderStatusToneSelect';
import { StatusPill } from '@/components/design';
import type { BusinessSettings } from '@/settings/business';
import {
  resolveOrderStatusTone,
  setOrderStatusColor,
  syncOrderStatusColors,
} from '@/settings/business';

type ListKey = 'channels' | 'payment_methods' | 'providers' | 'destinations';

const GROUPS: { key: ListKey; title: string; description: string }[] = [
  {
    key: 'channels',
    title: 'Értékesítési csatornák',
    description: 'Honnan érkezett a rendelés (piac, webshop, privát, stb.)',
  },
  {
    key: 'payment_methods',
    title: 'Fizetési módok',
    description: 'Kártya, utalás, utánvét, készpénz…',
  },
  {
    key: 'providers',
    title: 'Szolgáltatók',
    description: 'Fizetési platform, futár, terminál — vagy „Nincs”',
  },
  {
    key: 'destinations',
    title: 'Hová érkezik a pénz',
    description: 'Pl. szolgáltatónál parkol, privát számla, készpénz',
  },
];

export function BusinessOptionsEditor({
  value,
  onChange,
}: {
  value: BusinessSettings;
  onChange: (next: BusinessSettings) => void;
}) {
  const [drafts, setDrafts] = useState<Record<ListKey, string>>({
    channels: '',
    payment_methods: '',
    providers: '',
    destinations: '',
  });

  const addItem = (key: ListKey) => {
    const label = drafts[key].trim();
    if (!label) return;
    if (value[key].some((x) => x.toLowerCase() === label.toLowerCase())) {
      setDrafts((d) => ({ ...d, [key]: '' }));
      return;
    }
    onChange({ ...value, [key]: [...value[key], label] });
    setDrafts((d) => ({ ...d, [key]: '' }));
  };

  const removeItem = (key: ListKey, label: string) => {
    onChange({ ...value, [key]: value[key].filter((x) => x !== label) });
  };

  const updateStatuses = (statuses: string[]) =>
    onChange(syncOrderStatusColors({ ...value, order_statuses: statuses }));

  return (
    <div className="space-y-6">
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      {GROUPS.map((group) => (
        <div
          key={group.key}
          className="rounded-[10px] border border-[#E6E3F2] bg-white p-4 space-y-4 sm:p-5"
        >
          <div>
            <h4 className="text-sm font-semibold text-[#211D33]">{group.title}</h4>
            <p className="text-xs text-[#6E6A82] mt-1 leading-relaxed">{group.description}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 min-h-[2rem]">
            {value[group.key].map((item) => (
              <span
                key={item}
                className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#E6E3F2] bg-white pl-2.5 pr-0.5 py-0.5 text-xs font-medium sm:min-h-0 sm:py-1"
              >
                {item}
                {value[group.key].length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(group.key, item)}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded text-[#6E6A82] hover:bg-destructive/10 hover:text-destructive sm:min-h-6 sm:min-w-6"
                    aria-label={`${item} törlése`}
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            ))}
          </div>
          <div className="flex min-w-0 gap-2">
            <Input
              value={drafts[group.key]}
              onChange={(e) => setDrafts((d) => ({ ...d, [group.key]: e.target.value }))}
              placeholder="Új elem…"
              className="min-h-11 min-w-0 flex-1 text-sm sm:h-8 sm:min-h-0"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addItem(group.key);
                }
              }}
            />
            <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => addItem(group.key)}>
              <Plus size={14} />
            </Button>
          </div>
        </div>
      ))}
    </div>

    <div className="rounded-[10px] border border-[#E6E3F2] bg-white p-4 space-y-3 sm:p-5">
      <div>
        <h4 className="text-sm font-semibold text-[#211D33]">Rendelés státuszok</h4>
        <p className="text-xs text-[#6E6A82] mt-1">
          Státuszok és színeik a rendeléslistában. Új státusznál alapértelmezetten szürke.
        </p>
      </div>
      <div className="space-y-2">
        {value.order_statuses.map((status) => {
          const tone = resolveOrderStatusTone(value, status);
          return (
            <div
              key={status}
              className="grid grid-cols-1 items-center gap-2 rounded-[10px] border border-[#E6E3F2] bg-[#EFEDFD]/60 p-3 sm:grid-cols-[minmax(0,1fr)_8.5rem_auto] sm:px-3 sm:py-2"
            >
              <StatusPill status={tone} size="xs" dot>
                {status}
              </StatusPill>
              <OrderStatusToneSelect
                value={tone}
                onChange={(next) => onChange(setOrderStatusColor(value, status, next))}
                size="sm"
              />
              {value.order_statuses.length > 1 && (
                <button
                  type="button"
                  onClick={() => updateStatuses(value.order_statuses.filter((s) => s !== status))}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded text-[#6E6A82] hover:bg-destructive/10 hover:text-destructive sm:min-h-7 sm:min-w-7"
                  aria-label={`${status} törlése`}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <StatusDraft
        onAdd={(label) => {
          if (value.order_statuses.some((s) => s.toLowerCase() === label.toLowerCase())) return;
          updateStatuses([...value.order_statuses, label]);
        }}
      />
    </div>
    </div>
  );
}

function StatusDraft({ onAdd }: { onAdd: (label: string) => void }) {
  const [draft, setDraft] = useState('');
  return (
    <div className="flex min-w-0 gap-2">
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Új státusz…"
        className="min-h-11 min-w-0 flex-1 text-sm sm:h-8 sm:min-h-0"
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const label = draft.trim();
            if (label) onAdd(label);
            setDraft('');
          }
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          const label = draft.trim();
          if (label) onAdd(label);
          setDraft('');
        }}
      >
        <Plus size={14} />
      </Button>
    </div>
  );
}
