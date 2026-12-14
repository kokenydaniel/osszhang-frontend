'use client';

import classNames from 'classnames';
import { Button } from '@/components/ui/button';
import { Tooltip as UiTooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SectionPanel, StatusPill } from '@/components/design';
import { TierGatedButton } from '@/components/subscription/TierGatedButton';
import { useTierFeature } from '@/components/subscription/TierFeatureGate';
import { List, Plus, RefreshCw } from 'lucide-react';
import type { BusinessOrder } from '@/types/business';
import type { BusinessSettings } from '@/settings/business';
import type { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { BusinessOrdersTable } from './business-orders-table';

export type BusinessMonthlyTabProps = {
  selectedMonth: number;
  selectedYear: number;
  filteredOrders: BusinessOrder[];
  shopifyImportEnabled: boolean;
  isSyncing: boolean;
  syncShopify: () => void | Promise<void>;
  openForm: (order?: BusinessOrder) => void;
  deleteOrder: (id: number) => void | Promise<void>;
  updateOrderStatus: (id: number, orderStatus: string) => void | Promise<void>;
  requestDelete: ReturnType<typeof useConfirmDelete>['requestDelete'];
  isReader: boolean;
  bizOptions: BusinessSettings;
};

export function BusinessMonthlyTab({
  selectedMonth,
  selectedYear,
  filteredOrders,
  shopifyImportEnabled,
  isSyncing,
  syncShopify,
  openForm,
  deleteOrder,
  updateOrderStatus,
  requestDelete,
  isReader,
  bizOptions,
}: BusinessMonthlyTabProps) {
  const { allowed: shopifyAllowed } = useTierFeature('shopify_import');

  return (
    <SectionPanel
      title={`Rendelések · ${selectedYear}. ${String(selectedMonth).padStart(2, '0')}.`}
      description="Rendelések legújabb elöl, státusz szerint szűrhetően — manuális rögzítés vagy opcionális Shopify import"
      icon={List}
      className="max-sm:p-3.5 max-sm:[&_header_p]:hidden"
      badge={
        <StatusPill status="primary" className="max-sm:hidden">
          {filteredOrders.length} rendelés
        </StatusPill>
      }
      action={
        !isReader ? (
        <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>span]:flex-1 max-sm:[&_button]:min-h-11 max-sm:[&_button]:w-full">
          <UiTooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <TierGatedButton
                  feature="shopify_import"
                  featureLabel="Shopify import"
                  variant="outline"
                  size="sm"
                  onClick={syncShopify}
                  disabled={isSyncing || !shopifyImportEnabled || !shopifyAllowed}
                >
                  <RefreshCw size={13} className={classNames(isSyncing && 'animate-spin')} />
                  {isSyncing ? 'Szinkron…' : 'Shopify import'}
                </TierGatedButton>
              </span>
            </TooltipTrigger>
            {!shopifyImportEnabled && shopifyAllowed && (
              <TooltipContent side="bottom" className="max-w-xs text-center">
                A Shopify import ki van kapcsolva. Kapcsold be a Beállítások → Modulok → Vállalkozás menüpontban, ha használni szeretnéd.
              </TooltipContent>
            )}
          </UiTooltip>
          <Button size="sm" onClick={() => openForm()} className="max-sm:flex-1">
            <Plus size={13} /> Új rendelés
          </Button>
        </div>
        ) : undefined
      }
    >
      <BusinessOrdersTable
        filteredOrders={filteredOrders}
        openForm={openForm}
        deleteOrder={deleteOrder}
        updateOrderStatus={updateOrderStatus}
        requestDelete={requestDelete}
        isReader={isReader}
        bizOptions={bizOptions}
      />
    </SectionPanel>
  );
}
