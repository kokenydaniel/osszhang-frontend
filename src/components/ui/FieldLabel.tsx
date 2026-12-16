'use client';

import * as React from 'react';
import { Label } from '@/components/ui/label';
import { InfoTooltip, reactNodeToText } from '@/components/ui/InfoTooltip';
import { FieldHint } from '@/components/ui/FieldHint';
import classNames from 'classnames';

interface FieldLabelProps extends React.ComponentProps<typeof Label> {
  info?: React.ReactNode;
  hint?: React.ReactNode;
  required?: boolean;
}

export function FieldLabel({ info, hint, children, className, required, ...props }: FieldLabelProps) {
  const labelText = reactNodeToText(children);
  return (
    <div className="space-y-1">
      <div className="flex min-h-5 items-center gap-1.5">
        <Label className={classNames('text-xs font-bold leading-snug text-[#13233B]', className)} {...props}>
          {children}
          {required ? <span className="ml-0.5 font-semibold text-destructive" aria-hidden>*</span> : null}
        </Label>
        {info ? (
          <InfoTooltip
            content={info}
            side="top"
            label={labelText ? `${labelText} – további információ` : undefined}
          />
        ) : null}
      </div>
      {hint ? <FieldHint>{hint}</FieldHint> : null}
    </div>
  );
}
