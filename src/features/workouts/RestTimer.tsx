import { Pause, Play, RotateCcw, Timer, X } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { RestTimerState } from './use-rest-timer'


function format(seconds: number) {
  const whole = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** Floating bar above the tab bar while a rest is counting down. */
export function RestTimerBar({ timer }: { timer: RestTimerState }) {
  if (!timer.isVisible) return null
  const done = timer.remaining <= 0
  const progress = timer.duration ? 1 - timer.remaining / timer.duration : 1
  return (
    <div role="region" aria-label="Rest timer" className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mt-4 md:bottom-4">
      <div className={cn('overflow-hidden rounded-2xl border shadow-lg', done ? 'border-success bg-success/10' : 'bg-card')}>
        <div className="h-1 bg-muted">
          <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
        </div>
        <div className="flex items-center gap-2 p-2.5">
          <Timer className={cn('size-5 shrink-0', done ? 'text-success' : 'text-primary')} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-2xl leading-none font-black tabular-nums" aria-live={done ? 'assertive' : 'off'}>
              {done ? 'Rest over' : format(timer.remaining)}
            </p>
            <p className="text-xs text-muted-foreground">{done ? 'Start your next set' : `Rest ${format(timer.duration)}`}</p>
          </div>
          {!done && (
            <Button variant="ghost" size="sm" onClick={() => timer.adjust(-15)} aria-label="15 seconds less">
              −15
            </Button>
          )}
          {!done && (
            <Button variant="ghost" size="sm" onClick={() => timer.adjust(15)} aria-label="15 seconds more">
              +15
            </Button>
          )}
          {!done &&
            (timer.running ? (
              <Button variant="secondary" size="icon" onClick={timer.pause} aria-label="Pause rest timer">
                <Pause aria-hidden="true" />
              </Button>
            ) : (
              <Button variant="secondary" size="icon" onClick={timer.resume} aria-label="Resume rest timer">
                <Play aria-hidden="true" />
              </Button>
            ))}
          <Button variant="ghost" size="icon" onClick={timer.reset} aria-label="Reset rest timer">
            <RotateCcw aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" onClick={timer.close} aria-label="Close rest timer">
            <X aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  )
}
