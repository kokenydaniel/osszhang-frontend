import { useState } from 'react';
import { ChevronDown, Pencil, Plus, Trash2, Lock, Users } from 'lucide-react';
import classNames from 'classnames';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import type { WalletProfile } from '@/types';

export interface WalletSwitcherProps {
  className?: string;
  compact?: boolean;
  fullWidthMobile?: boolean;

  wallets: WalletProfile[];
  activeWalletId: number | null;
  canEdit: boolean;
  canCreatePrivate: boolean;
  userId?: number;
  submitting: boolean;
  deletingWalletId: number | null;

  onSelectWallet: (id: number) => void;
  onCreateSubmit: (name: string) => Promise<void>;
  onRenameSubmit: (id: number, name: string) => Promise<void>;
  onRequestDeleteWallet: (wallet: WalletProfile) => void;
  onRequestUpgrade: () => void;
}

function WalletTypeIcon({ isShared, size = 14 }: { isShared: boolean; size?: number }) {
  if (isShared) {
    return <Users size={size} className="shrink-0" aria-hidden />;
  }
  return <Lock size={size} className="shrink-0" aria-hidden />;
}

export function WalletSwitcher({
  className,
  compact = false,
  fullWidthMobile = true,
  wallets,
  activeWalletId,
  canEdit,
  canCreatePrivate,
  userId,
  submitting,
  deletingWalletId,
  onSelectWallet,
  onCreateSubmit,
  onRenameSubmit,
  onRequestDeleteWallet,
  onRequestUpgrade,
}: WalletSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newWalletName, setNewWalletName] = useState('');
  const [renamingWalletId, setRenamingWalletId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const activeWallet = wallets.find((w) => w.id === activeWalletId) ?? wallets[0];
  const activeIsShared = activeWallet?.is_shared ?? true;

  const canDeleteWallet = (wallet: WalletProfile) => !wallet.is_shared && wallet.owner_id === userId;
  const canRenameWallet = (wallet: WalletProfile) => !wallet.is_shared && wallet.owner_id === userId;

  const handleSelect = (walletId: number) => {
    onSelectWallet(walletId);
    setOpen(false);
    setCreating(false);
  };

  const handleCreateClick = (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    if (!canCreatePrivate) {
      onRequestUpgrade();
      setOpen(false);
      return;
    }
    setCreating(true);
    setNewWalletName('');
  };

  const handleCreateSubmitAction = async () => {
    const name = newWalletName.trim();
    if (!name) return;
    await onCreateSubmit(name);
    setCreating(false);
    setOpen(false);
    setNewWalletName('');
  };

  const startRenameWallet = (e: React.MouseEvent<HTMLElement>, wallet: WalletProfile) => {
    e.preventDefault();
    e.stopPropagation();
    setRenamingWalletId(wallet.id);
    setRenameValue(wallet.name);
    setCreating(false);
  };

  const handleRenameSubmitAction = async (walletId: number) => {
    const name = renameValue.trim();
    if (!name) return;
    await onRenameSubmit(walletId, name);
    setRenamingWalletId(null);
    setRenameValue('');
  };

  return (
    <div className={classNames('relative min-w-0', fullWidthMobile ? 'w-full sm:w-auto' : 'w-auto', className)}>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={classNames(
              'inline-flex min-w-0 items-center gap-2 rounded-lg border text-sm font-medium text-foreground',
              'hover:bg-[#EEF4FB] transition-colors touch-manipulation',
              activeIsShared
                ? 'border-[#D9E2EF] bg-[#E3EEF9]/60'
                : 'border-[#D9E2EF] bg-white',
              compact ? 'h-8 max-lg:h-11 px-2.5' : 'h-9 max-lg:h-11 px-3',
              fullWidthMobile ? 'w-full justify-between sm:w-auto sm:justify-start sm:max-w-[12rem]' : 'max-w-[12rem]',
            )}
          >
            <span
              className={classNames(
                'flex h-7 w-7 items-center justify-center rounded-[8px] shrink-0',
                activeIsShared ? 'bg-white text-[#125E9F]' : 'bg-[#E3EEF9] text-[#125E9F]',
              )}
            >
              <WalletTypeIcon isShared={activeIsShared} size={14} />
            </span>
            {!compact && (
              <span className="min-w-0 truncate text-left leading-snug">{activeWallet?.name ?? 'Kassza'}</span>
            )}
            <ChevronDown
              size={16}
              className={classNames(
                'text-[#5A6B84] transition-transform shrink-0',
                fullWidthMobile && 'ml-auto sm:ml-0',
                open && 'rotate-180',
              )}
            />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          className="w-[calc(100vw-24px)] max-w-[300px] max-h-[min(70vh,calc(100dvh-6rem))] overflow-y-auto overscroll-contain"
        >
          <DropdownMenuLabel className="text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-[#5A6B84] px-2.5 py-1.5">
            Kasszák
          </DropdownMenuLabel>

          {wallets.map((wallet) => {
            const selected = wallet.id === activeWallet?.id;
            const isShared = wallet.is_shared;
            const isRenaming = renamingWalletId === wallet.id;

            if (isRenaming) {
              return (
                <div key={wallet.id} className="px-2.5 py-2 space-y-2" onClick={(e) => e.stopPropagation()}>
                  <Input
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    placeholder="Kassza neve"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleRenameSubmitAction(wallet.id);
                      if (e.key === 'Escape') setRenamingWalletId(null);
                    }}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      loading={submitting}
                      onClick={() => void handleRenameSubmitAction(wallet.id)}
                    >
                      Mentés
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setRenamingWalletId(null)}>
                      Mégse
                    </Button>
                  </div>
                </div>
              );
            }

            return (
              <div key={wallet.id} className="flex items-center gap-1 px-1 py-0.5">
                <DropdownMenuItem
                  className={classNames(
                    'flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-[8px] px-2.5 py-2 text-left text-sm leading-snug transition-colors cursor-pointer',
                    selected
                      ? 'bg-[#E3EEF9] text-[#13233B] focus:bg-[#E3EEF9] focus:text-[#13233B]'
                      : 'text-[#13233B]',
                  )}
                  onSelect={(e) => {
                    e.preventDefault();
                    handleSelect(wallet.id);
                  }}
                >
                  <span
                    className={classNames(
                      'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]',
                      'bg-[#E3EEF9] text-[#125E9F]',
                    )}
                  >
                    <WalletTypeIcon isShared={isShared} size={18} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate font-bold leading-snug">{wallet.name}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-[#5A6B84]">
                      {isShared ? 'Közös kassza' : 'Privát kassza'}
                    </span>
                  </span>
                </DropdownMenuItem>

                {canRenameWallet(wallet) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="h-11 w-11 lg:h-9 lg:w-9 text-[#5A6B84] hover:text-[#13233B] shrink-0"
                    onClick={(e) => startRenameWallet(e, wallet)}
                  >
                    <Pencil size={16} />
                  </Button>
                )}
                {canDeleteWallet(wallet) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={deletingWalletId === wallet.id}
                    className="h-11 w-11 lg:h-9 lg:w-9 text-[#5A6B84] hover:bg-destructive/10 hover:text-destructive shrink-0"
                    onClick={(e) => {
                      e.preventDefault();
                      onRequestDeleteWallet(wallet);
                    }}
                  >
                    <Trash2 size={16} />
                  </Button>
                )}
              </div>
            );
          })}

          <DropdownMenuSeparator />

          {creating ? (
            <div className="px-2.5 py-2 space-y-2" onClick={(e) => e.stopPropagation()}>
              <Input
                value={newWalletName}
                onChange={(e) => setNewWalletName(e.target.value)}
                placeholder="Pl. Saját zsebpénz"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreateSubmitAction();
                  if (e.key === 'Escape') setCreating(false);
                }}
              />
              <div className="flex gap-2">
                <Button size="sm" className="flex-1" loading={submitting} onClick={() => void handleCreateSubmitAction()}>
                  Létrehozás
                </Button>
                <Button size="sm" variant="outline" onClick={() => setCreating(false)}>
                  Mégse
                </Button>
              </div>
            </div>
          ) : canEdit ? (
            <DropdownMenuItem
              className="flex min-h-11 items-center gap-2 px-2.5 py-2 text-sm font-bold leading-snug text-[#125E9F] cursor-pointer mx-1 mb-1"
              onSelect={(e: Event) => handleCreateClick(e as unknown as React.MouseEvent<HTMLElement>)}
            >
              <Plus size={16} />
              Új privát kassza
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
