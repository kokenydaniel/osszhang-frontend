import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"
import { Slot } from "radix-ui"

import classNames from "classnames"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 max-lg:min-w-0 max-lg:shrink max-lg:whitespace-normal max-lg:text-center items-center justify-center gap-2 rounded-lg border border-transparent text-sm font-bold leading-tight whitespace-nowrap transition-colors outline-none select-none cursor-pointer focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline:
          "border-[#D9E2EF] bg-white text-[#13233B] hover:bg-[#EEF4FB]",
        secondary:
          "bg-[#E3EEF9] text-[#125E9F] hover:bg-[#C9DDF2] aria-expanded:bg-[#C9DDF2]",
        ghost:
          "text-[#13233B] hover:bg-[#EEF4FB] hover:text-[#13233B] aria-expanded:bg-[#EEF4FB]",
        // Primary action on a deep-blue surface. Use this variant instead of
        // overriding bg/text via className: classNames does not merge
        // conflicting utilities, so an override can lose to the variant.
        inverse:
          "border-white bg-white text-[#0B3D6E] hover:bg-[#E3EEF9] hover:text-[#0B3D6E] focus-visible:ring-white/70",
        "inverse-outline":
          "border-white/35 bg-white/10 text-white hover:bg-white/20 hover:text-white focus-visible:ring-white/70",
        destructive:
          "bg-destructive text-primary-foreground hover:bg-destructive/90",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-11 gap-2 px-4 py-2.5",
        xs: "h-7 max-lg:min-h-11 gap-1.5 px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-[38px] max-lg:min-h-11 gap-2 px-3.5 py-[9px] text-sm [&_svg:not([class*='size-'])]:size-3.5",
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
