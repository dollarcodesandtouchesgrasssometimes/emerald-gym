import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import type { ThemePreference } from './theme'
import { useTheme } from './useTheme'

const OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light theme', icon: Sun },
  { value: 'dark', label: 'Dark theme', icon: Moon },
  { value: 'system', label: 'Use system theme', icon: Monitor },
]

/**
 * Three-way switch: light, dark or follow the system. `compact` shows one button that
 * cycles through the three (for tight phone headers).
 */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { preference, setPreference } = useTheme()

  if (compact) {
    const index = OPTIONS.findIndex((option) => option.value === preference)
    const { icon: Icon, label } = OPTIONS[index]!
    const next = OPTIONS[(index + 1) % OPTIONS.length]!
    return (
      <button type="button" title={`${label}. Switch to ${next.label.toLowerCase()}`} aria-label={`${label}. Switch to ${next.label.toLowerCase()}`} onClick={() => setPreference(next.value)} className="grid size-10 place-items-center rounded-full pointer-coarse:size-11 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
        <Icon className="size-[1.15rem]" aria-hidden="true" />
      </button>
    )
  }

  return (
    <div role="group" aria-label="Colour theme" className="flex items-center gap-0.5 rounded-full border bg-card p-0.5">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const isSelected = preference === value
        return (
          <button
            key={value}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={isSelected}
            onClick={() => setPreference(value)}
            className={`grid size-8 place-items-center rounded-full transition-colors ${
              isSelected
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="size-4" aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}
