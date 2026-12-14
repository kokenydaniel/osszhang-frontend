import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"
import { Slot } from "radix-ui"

import classNames from "classnames"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 max-lg:min-w-0 max-lg:shrink max-lg:whitespace-normal max-lg:text-center items-center justify-center rounded-lg border border-transparent text-sm font-bold whitespace-nowrap transition-colors outline-none select-none cursor-pointer focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline:
          "border-[#E6E3F2] bg-white text-[#211D33] hover:bg-[#F4F2FE]",
        secondary:
          "bg-[#EFEDFD] text-[#5748D6] hover:bg-[#E3DEFC] aria-expanded:bg-[#E3DEFC]",
        ghost:
          "text-[#211D33] hover:bg-[#F4F2FE] hover:text-[#211D33] aria-expanded:bg-[#F4F2FE]",
        destructive:
          "bg-destructive text-primary-foreground hover:bg-destructive/90",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-[42px] max-lg:min-h-11 gap-[7px] px-4 py-2.5",
        xs: "h-7 max-lg:min-h-11 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-[38px] max-lg:min-h-11 gap-[7px] px-3.5 py-[9px] text-sm [&_svg:not([class*='size-'])]:size-3.5",
        lg: "min-h-11 gap-2 px-5 py-3",
        icon: "size-9 max-lg:min-h-11 max-lg:min-w-11",
        "icon-xs": "size-7 max-lg:min-h-11 max-lg:min-w-11 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 max-lg:min-h-11 max-lg:min-w-11",
        "icon-lg": "size-10 max-lg:min-h-11 max-lg:min-w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  children,
  disabled,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"
  const isDisabled = disabled || loading
  const isIconOnly =
    size === "icon" || size === "icon-xs" || size === "icon-sm" || size === "icon-lg"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-loading={loading ? "" : undefined}
      aria-busy={loading || undefined}
      className={classNames(
        buttonVariants({ variant, size, className }),
        loading && !isIconOnly && "[&>svg:not([data-slot=button-loader])]:hidden",
      )}
      disabled={isDisabled}
      {...props}
    >
      {loading ? (
        isIconOnly ? (
          <Loader2 data-slot="button-loader" className="animate-spin" aria-hidden />
        ) : (
          <>
            <Loader2 data-slot="button-loader" className="animate-spin" aria-hidden />
            {children}
          </>
        )
      ) : (
        children
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
