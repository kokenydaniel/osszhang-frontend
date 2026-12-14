'use client';

import { useMemo, useState } from 'react';
import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import {
  Bot,
  Building2,
  Coins,
  Droplets,
  Gauge,
  HandCoins,
  LayoutGrid,
  MapPinned,
  Paperclip,
  PiggyBank,
  Shield,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductUpdatePreview } from '@/components/product-updates/ProductUpdatePreview';
import {
  mergeProductUpdatePayload,
  PRODUCT_UPDATE_CATEGORY_LABELS,
  PRODUCT_UPDATE_TEMPLATES,
  type ProductUpdateTemplate,
  type ProductUpdateTemplateCategory,
} from '@/config/product-update-templates';
import type { ProductUpdatePayload } from '@/types/admin';

const TEMPLATE_ICONS: Record<string, LucideIcon> = {
  Wallet,
  PiggyBank,
  TrendingDown,
  Droplets,
  Gauge,
  ShoppingBag,
  Coins,
  Shield,
  Building2,
  HandCoins,
  MapPinned,
  Sparkles,
  Bot,
  Paperclip,
  LayoutGrid,
};

const CATEGORY_ORDER: ProductUpdateTemplateCategory[] = ['module', 'feature', 'integration', 'tip'];

type ProductUpdateComposePanelProps = {
  creating?: boolean;
  onPublish: (payload: ProductUpdatePayload) => void | Promise<void>;
};

export function ProductUpdateComposePanel({ creating = false, onPublish }: ProductUpdateComposePanelProps) {
  const [selectedId, setSelectedId] = useState<string>(PRODUCT_UPDATE_TEMPLATES[0]?.id ?? '');
  const [category, setCategory] = useState<ProductUpdateTemplateCategory>('module');

  const selectedTemplate = useMemo(
    () => PRODUCT_UPDATE_TEMPLATES.find((t) => t.id === selectedId) ?? PRODUCT_UPDATE_TEMPLATES[0],
    [selectedId],
  );

  const filteredTemplates = useMemo(
    () => PRODUCT_UPDATE_TEMPLATES.filter((t) => t.category === category),
    [category],
  );

  const previewPayload = selectedTemplate ? mergeProductUpdatePayload(selectedTemplate) : null;

  const selectTemplate = (template: ProductUpdateTemplate) => {
    setSelectedId(template.id);
    setCategory(template.category);
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex min-w-0 flex-col gap-4 rounded-[10px] border border-[#E6E3F2] bg-white p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-foreground">Mit jelentünk be?</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Válassz sablont — a szöveg, bullet pontok és „Hol találod” automatikusan kitöltődik.
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                const first = PRODUCT_UPDATE_TEMPLATES.find((t) => t.category === cat);
                if (first) setSelectedId(first.id);
              }}
              className={classNames(
                'inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold transition-colors',
                category === cat
                  ? 'border-[#6D5DF6] bg-[#EFEDFD] text-[#5748D6]'
                  : 'border-[#E6E3F2] bg-white text-[#6E6A82] hover:bg-[#F4F2FE] hover:text-[#211D33]',
              )}
            >
              {PRODUCT_UPDATE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
          {filteredTemplates.map((template) => {
            const Icon = TEMPLATE_ICONS[template.heroIcon] ?? Sparkles;
            const active = template.id === selectedId;
            return (
              <button
                key={template.id}
                type="button"
                onClick={() => selectTemplate(template)}
                className={classNames(
                  'flex min-h-11 min-w-0 items-start gap-3 rounded-[10px] border p-4 text-left transition-colors',
                  active
                    ? 'border-[#6D5DF6] bg-[#EFEDFD] ring-1 ring-[#6D5DF6]'
                    : 'border-[#E6E3F2] bg-white hover:bg-[#F4F2FE]',
                )}
              >
                <span
                  className={classNames(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                    active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
                  )}
                >
                  <Icon size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground truncate">{template.label}</span>
                  <span className="block text-[0.72rem] text-muted-foreground mt-0.5 line-clamp-2 leading-snug">
                    {template.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-[#E6E3F2] pt-3 [&>button]:w-full sm:[&>button]:w-auto">
          <Button
            size="lg"
            loading={creating}
            disabled={!previewPayload}
            onClick={() => previewPayload && void onPublish(previewPayload)}
          >
            {creating ? 'Közzététel…' : 'Létrehozás és aktiválás'}
          </Button>
          <p className="text-xs text-muted-foreground max-w-md">
            A user a jobb oldali előnézet szerinti nagy modalt látja belépéskor.
          </p>
        </div>
      </div>

      <div className="h-fit min-w-0 space-y-3 xl:sticky xl:top-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Előnézet — így látja a user
        </p>
        {previewPayload ? <ProductUpdatePreview update={previewPayload} compact /> : null}
      </div>
    </div>
  );
}
