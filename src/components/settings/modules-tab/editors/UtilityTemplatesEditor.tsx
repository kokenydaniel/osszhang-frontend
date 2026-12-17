'use client';

import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { UtilityTemplate } from '@/config/utility-templates';
import { utilitiesCalculations } from '@/calculations/utilities';
import type { UtilitySplitRule } from '@/types';
import { NativeSelect } from '@/components/ui/native-select';

const SPLIT_RULES: UtilitySplitRule[] = ['shared', 'household-private', 'partner-private'];

const emptyRow = (): UtilityTemplate => ({
  type: '',
  total: 0,
  due_day: 15,
  split_rule: 'shared',
});

export function UtilityTemplatesEditor({
  value,
  onChange,
  isAdmin,
  partnerSharePercent = 50,
}: {
  value: UtilityTemplate[];
  onChange: (next: UtilityTemplate[]) => void;
  isAdmin: boolean;
  /** Household default partner share, shown in the shared-rule label. */
  partnerSharePercent?: number;
}) {
  const updateRow = (index: number, patch: Partial<UtilityTemplate>) => {
    onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const removeRow = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      {value.length === 0 ? (
        <p className="text-sm text-[#5A6B84] rounded-lg border border-dashed border-[#D9E2EF] px-4 py-3">
          Még nincs sablon. Új háztartásnál először itt állítsd be a rendszeres rezsi tételeket, vagy másold a múlt hónapot a
          Rezsi oldalon.
        </p>
      ) : (
        <div className="space-y-2">
          {value.map((row, index) => (
            <div
              key={index}
              className="rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9]/60 p-3 space-y-2"
            >
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_100px_72px_140px_auto] gap-2 items-end"
            >
              <div className="space-y-1">
                <span className="text-[0.65rem] font-medium uppercase tracking-wider text-[#5A6B84]">Megnevezés</span>
                <Input
                  value={row.type}
                  onChange={(e) => updateRow(index, { type: e.target.value })}
                  placeholder="pl. Víz, Gáz"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[0.65rem] font-medium uppercase tracking-wider text-[#5A6B84]">Összeg (Ft)</span>
                <Input
                  type="number"
                  min={0}
                  value={row.total || ''}
                  onChange={(e) => updateRow(index, { total: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-1">
                <span className="text-[0.65rem] font-medium uppercase tracking-wider text-[#5A6B84]">Nap</span>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={row.due_day}
                  onChange={(e) => updateRow(index, { due_day: Math.min(28, Math.max(1, Number(e.target.value) || 15)) })}
                />
              </div>
              <div className="space-y-1">
                <span className="text-[0.65rem] font-medium uppercase tracking-wider text-[#5A6B84]">Megosztás</span>
                <NativeSelect
                  value={row.split_rule}
                  onChange={(e) => updateRow(index, { split_rule: e.target.value as UtilitySplitRule })}
                >
                  {SPLIT_RULES.map((rule) => (
                    <option key={rule} value={rule}>
                      {utilitiesCalculations.splitRuleLabel(rule, true, row.partner_share_percent ?? partnerSharePercent)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <Button type="button" variant="ghost" size="icon-sm" className="text-[#5A6B84] hover:text-destructive" onClick={() => removeRow(index)}>
                <Trash2 size={14} />
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="space-y-1">
                <span className="text-[0.65rem] font-medium uppercase tracking-wider text-[#5A6B84]">Szolgáltató</span>
                <Input
                  value={row.provider ?? ''}
                  onChange={(e) => updateRow(index, { provider: e.target.value })}
                  placeholder="pl. MVM"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[0.65rem] font-medium uppercase tracking-wider text-[#5A6B84]">Fizetési mód</span>
                <Input
                  value={row.payment_method ?? ''}
                  onChange={(e) => updateRow(index, { payment_method: e.target.value })}
                  placeholder="pl. csoportos beszedés"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[0.65rem] font-medium uppercase tracking-wider text-[#5A6B84]">Költségvetés kategória</span>
                <Input
                  value={row.budget_category ?? ''}
                  onChange={(e) => updateRow(index, { budget_category: e.target.value })}
                  placeholder="pl. Rezsi"
                />
              </div>
            </div>
            </div>
          ))}
        </div>
      )}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, emptyRow()])}>
        <Plus size={13} /> Sablon sor hozzáadása
      </Button>
    </div>
  );
}
