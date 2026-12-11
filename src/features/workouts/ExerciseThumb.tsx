import { Activity, Dumbbell, Footprints, HeartPulse, PersonStanding, Shield, StretchHorizontal, Zap } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { MuscleGroup } from '@/types/fitness'

const icons: Record<MuscleGroup, typeof Dumbbell> = {
  chest: Shield,
  back: PersonStanding,
  shoulders: Zap,
  biceps: Dumbbell,
  triceps: Dumbbell,
  legs: Footprints,
  glutes: Footprints,
  core: Activity,
  full_body: PersonStanding,
  cardio: HeartPulse,
  mobility: StretchHorizontal,
}

/**
 * Placeholder artwork for an exercise. No photos or videos are bundled (licensed demo
 * media can be added later per exercise); an icon for the main muscle group stands in.
 */
export function ExerciseThumb({ muscle, size = 'md', className }: { muscle: MuscleGroup; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const Icon = icons[muscle]
  return (
    <span aria-hidden="true" className={cn('grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary/15 to-chart-2/15 text-primary', size === 'sm' ? 'size-10' : size === 'md' ? 'size-12' : 'h-40 w-full rounded-2xl', className)}>
      <Icon className={size === 'lg' ? 'size-14' : 'size-5'} />
    </span>
  )
}
