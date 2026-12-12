import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'highlight'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

const base =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,color,transform,box-shadow] duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground shadow-[0_8px_24px_-12px_var(--primary)] hover:bg-primary/90',
  secondary: 'border bg-card text-foreground hover:bg-muted',
  ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
  danger: 'bg-danger text-danger-foreground hover:bg-danger/90',
  /** Performance accent for hero calls to action over photography. */
  highlight: 'bg-highlight text-background hover:bg-highlight/90',
}

const sizes: Record<ButtonSize, string> = {
  // Touch screens get 44px-tall targets; mouse users keep the compact sizes.
  sm: 'h-8 px-3 text-sm pointer-coarse:h-11 pointer-coarse:px-4',
  md: 'h-10 px-5 text-sm pointer-coarse:h-11',
  lg: 'h-12 px-5 text-base',
  icon: 'size-10 pointer-coarse:size-11',
}

/** Shared by <Button> and <ButtonLink>, so a link can look exactly like a button. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string): string {
  return cn(base, variants[variant], sizes[size], className)
}
