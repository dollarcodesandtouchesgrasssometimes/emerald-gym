/**
 * Joins class names, skipping falsy values:
 *   cn('px-4', isActive && 'bg-accent', className)
 *
 * It does not resolve conflicting Tailwind classes (e.g. 'p-2' and 'p-4'). If that
 * becomes necessary (for example when adding shadcn/ui), swap this for
 * `clsx` + `tailwind-merge` and keep the same name.
 */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}
