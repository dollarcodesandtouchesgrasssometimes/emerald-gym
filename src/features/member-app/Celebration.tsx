import { Trophy } from 'lucide-react'
import { Button, Dialog } from '@/components/ui'

/**
 * Personal-record celebration after a workout. The records come from the member's own
 * logged sets (no comparison with anyone else). The trophy pops in (motion-safe only).
 */
export function Celebration({ records, onClose }: { records: string[]; onClose: () => void }) {
  return (
    <Dialog open={records.length > 0} onClose={onClose} title={records.length === 1 ? 'New personal record' : `${records.length} new personal records`} footer={<Button className="w-full" onClick={onClose}>Keep going</Button>}>
      <div className="flex flex-col items-center text-center">
        <span className="brand-gradient grain relative grid size-24 place-items-center rounded-full shadow-lift motion-safe:animate-celebrate">
          <Trophy className="size-10 text-highlight" aria-hidden="true" />
        </span>
        <ul className="mt-5 space-y-1">
          {records.map((name) => (
            <li key={name} className="font-display text-lg font-semibold">{name}</li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-muted-foreground">Your best set yet, saved to your records.</p>
      </div>
    </Dialog>
  )
}
