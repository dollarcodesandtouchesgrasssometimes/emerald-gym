import { useNavigate } from 'react-router'
import { useAction } from '@/hooks/useAction'
import { startSession } from '@/services/workouts'

/** Starts a workout (from a routine or empty) and opens the logging screen. */
export function useStartWorkout(memberId: string) {
  const navigate = useNavigate()
  const start = useAction(startSession)
  return {
    isBusy: start.isBusy,
    async run(source: { routineId: string } | { empty: true }) {
      const result = await start.run(memberId, source)
      if (result.ok) navigate(`/member/workouts/session/${result.value.id}`)
    },
  }
}
