import * as React from 'react';
import classNames from 'classnames';

/** Shared <textarea> matching Input/NativeSelect tokens. */
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={classNames(
        'min-h-11 w-full min-w-0 rounded-[8px] border border-[#D9E2EF] bg-white px-3 py-2.5 text-sm max-lg:text-base leading-normal text-[#13233B] transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
