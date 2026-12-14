import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import classNames from "classnames"

const badgeVariants = cva(
  "group/badge inline-flex h-[22px] w-fit max-w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border border-transparent px-[9px] text-center align-middle text-xs font-bold leading-none whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&>*]:min-w-0 [&>span]:truncate [&>svg]:pointer-events-none [&>svg]:block [&>svg]:size-3! [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-[#EFEDFD] text-[#5748D6] [a]:hover:bg-[#E3DEFC]",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 [a]:hover:bg-destructive/20",
        outline:
          "border-[#E6E3F2] bg-white text-[#211D33] [a]:hover:bg-[#F4F2FE]",
        ghost:
          "text-[#6E6A82] hover:bg-[#F4F2FE] hover:text-[#211D33]",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={classNames(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
