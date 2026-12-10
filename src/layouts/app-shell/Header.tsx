import { BrandMark } from '@/components/BrandMark'
import { ThemeToggle } from '@/features/theme'

interface HeaderProps {
  title: string
}

/** Top bar. Shows the brand on phones (where there is no sidebar) and the page title on larger screens. */
export function Header({ title }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b bg-background/90 px-4 backdrop-blur md:px-6">
      <div className="md:hidden">
        <BrandMark />
      </div>
      <h1 className="hidden text-lg font-semibold md:block">{title}</h1>
      <ThemeToggle />
    </header>
  )
}
