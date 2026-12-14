import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import classNames from "classnames"

const badgeVariants = cva(
  "group/badge inline-flex min-h-5 h-auto w-fit max-w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border border-transparent px-[9px] py-[2px] text-center text-xs font-bold leading-[18px] whitespace-nowrap max-lg:whitespace-normal max-lg:break-words transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&>svg]:pointer-events-none [&>svg]:size-3!",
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
