'use client';

import React from 'react';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { CheckCircle2, XCircle, Info, X, AlertTriangle } from 'lucide-react';
import classNames from 'classnames';
import { Button } from '@/components/ui/button';

export const Toaster: React.FC = () => {
  const { notifications, removeNotification } = useNotificationStore();
  if (notifications.length === 0) return null;

  const config = {
    success: { icon: CheckCircle2, className: 'bg-[#E7F6EE] border-[#E6E3F2] text-[#211D33]', iconClass: 'text-[#177A4C]' },
    error:   { icon: XCircle,      className: 'bg-[#FDEBEC] border-[#E6E3F2] text-[#211D33]',        iconClass: 'text-[#B42332]' },
    warning: { icon: AlertTriangle,className: 'bg-[#FDF0DC] border-[#F2DCAE] text-[#211D33]',       iconClass: 'text-[#9A5F04]' },
    info:    { icon: Info,         className: 'bg-[#E8F1FC] border-[#E6E3F2] text-[#211D33]',           iconClass: 'text-[#1F5FA8]' },
  };

  return (
    <div className="fixed top-5 left-4 right-4 sm:left-auto sm:right-6 z-[20000] flex flex-col gap-2 sm:w-full sm:max-w-sm">
      {notifications.map(n => {
        const c = config[n.type as keyof typeof config] || config.info;
        const Icon = c.icon;
        return (
          <div
            key={n.id}
            className={classNames(
              "flex items-center gap-3 p-3.5 rounded-[10px] border shadow-lg animate-in slide-in-from-right-8 duration-200",
              c.className
            )}
          >
            <Icon size={18} className={classNames("shrink-0", c.iconClass)} />
            <p className="flex-1 min-w-0 break-words text-sm font-semibold leading-snug">{n.message}</p>
            <button
              onClick={() => removeNotification(n.id)}
              className="shrink-0 -my-1.5 -mr-1.5 flex h-11 w-11 items-center justify-center rounded-[8px] text-[#6E6A82] hover:bg-white/60 hover:text-[#211D33] transition-colors"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
