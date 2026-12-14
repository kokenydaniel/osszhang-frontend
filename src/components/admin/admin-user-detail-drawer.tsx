'use client';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { AdminUserDetailPanel } from './admin-user-detail-panel';
import type { AdminUser } from '@/types/admin';

type AdminUserDetailDrawerProps = {
  open: boolean;
  user: AdminUser | null;
  canManageUser: (user: AdminUser) => boolean;
  onClose: () => void;
  onActivate: (user: AdminUser) => void;
  onDeactivate: (user: AdminUser) => void;
  onImpersonate: (user: AdminUser) => void;
};

export function AdminUserDetailDrawer({
  open,
  user,
  canManageUser,
  onClose,
  onActivate,
  onDeactivate,
  onImpersonate,
}: AdminUserDetailDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="bottom" className="mx-auto w-full overflow-y-auto shadow-none sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Felhasználó részletei</SheetTitle>
          <SheetDescription>Platform szintű felhasználói adatok és műveletek.</SheetDescription>
        </SheetHeader>
        {user ? (
          <div className="px-[22px] pb-[22px] max-sm:px-4 max-sm:pb-4">
            <AdminUserDetailPanel
              user={user}
              canManage={canManageUser(user)}
              onActivate={() => onActivate(user)}
              onDeactivate={() => onDeactivate(user)}
              onImpersonate={() => onImpersonate(user)}
            />
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
