import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import type { ThemePreference } from './theme'
import { useTheme } from './useTheme'

const OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light theme', icon: Sun },
  { value: 'dark', label: 'Dark theme', icon: Moon },
  { value: 'system', label: 'Use system theme', icon: Monitor },
]

/** Three-way switch: light, dark or follow the system. */
export function ThemeToggle() {
  const { preference, setPreference } = useTheme()

  return (
    <div role="group" aria-label="Colour theme" className="flex items-center gap-0.5 rounded-lg border bg-muted p-0.5">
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
            className={`grid size-8 place-items-center rounded-md transition-colors ${
              isSelected
                ? 'bg-background text-foreground shadow-sm'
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
