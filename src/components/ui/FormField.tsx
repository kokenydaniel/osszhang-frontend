'use client';

import * as React from 'react';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { FieldHint } from '@/components/ui/FieldHint';
import classNames from 'classnames';

interface FormFieldProps {
  label: React.ReactNode;
  info?: React.ReactNode;
  hint?: React.ReactNode;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormField({ label, info, hint, required, children, className }: FormFieldProps) {
  return (
    <div className={classNames('flex min-w-0 flex-col gap-1.5 [&>*]:min-w-0 [&>*]:max-w-full', className)}>
      <FieldLabel info={info} required={required}>
        {label}
      </FieldLabel>
      {children}
      {hint ? <FieldHint>{hint}</FieldHint> : null}
    </div>
  );
}
