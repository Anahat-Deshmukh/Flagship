import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

// Local shadcn/ui button variants for the public site and console.
const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2.5 rounded-lg font-medium text-sm transition-colors disabled:pointer-events-none disabled:opacity-60 [&_svg]:shrink-0 [&_svg]:size-4',
  {
    variants: {
      variant: {
        default: 'bg-primary text-white hover:bg-blue-500 shadow-[inset_0_1px_1px_#ffffff38]',
        outline: 'border border-border bg-[#101115] hover:bg-[#1b1d24]',
        ghost: 'text-muted-foreground hover:text-white hover:bg-white/5',
        light: 'text-zinc-950 bg-zinc-100 hover:bg-white',
      },
      size: { default: 'h-11 px-5', sm: 'h-9 px-4 text-[13px]', icon: 'size-9' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)
type Props = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }
export function Button({ className, variant, size, asChild = false, ...props }: Props) {
  const Component = asChild ? Slot : 'button'
  return (
    <Component
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
