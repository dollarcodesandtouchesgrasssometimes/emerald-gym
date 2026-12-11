import { useMemo } from 'react'

const SIZE = 25

/** Small deterministic hash so the same text always draws the same pattern. */
function seeded(text: string) {
  let state = 2166136261
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619)
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507)
    state = Math.imul(state ^ (state >>> 13), 3266489909)
    return ((state ^= state >>> 16) >>> 0) / 4294967296
  }
}

function isFinder(x: number, y: number) {
  const inBox = (bx: number, by: number) => x >= bx && x < bx + 7 && y >= by && y < by + 7
  return inBox(0, 0) || inBox(SIZE - 7, 0) || inBox(0, SIZE - 7)
}

/**
 * A QR-LOOKING pattern for the demo membership card. It is NOT a real QR code and
 * cannot be scanned: the demo has no signed, expiring codes or a server to check them,
 * so drawing a scannable code would suggest security that does not exist.
 */
export function DemoQrCode({ value, className }: { value: string; className?: string }) {
  const cells = useMemo(() => {
    const random = seeded(value)
    const list: [number, number][] = []
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (isFinder(x, y) || (x < 8 && y < 8) || (x > SIZE - 9 && y < 8) || (x < 8 && y > SIZE - 9)) continue
        if (random() > 0.52) list.push([x, y])
      }
    }
    return list
  }, [value])

  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="currentColor" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="white" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="currentColor" />
    </g>
  )

  return (
    <svg viewBox={`-2 -2 ${SIZE + 4} ${SIZE + 4}`} className={className} role="img" aria-label="Demo QR pattern (not scannable)">
      <rect x="-2" y="-2" width={SIZE + 4} height={SIZE + 4} rx="2" fill="white" />
      <g className="text-neutral-900">
        {cells.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />
        ))}
        {finder(0, 0)}
        {finder(SIZE - 7, 0)}
        {finder(0, SIZE - 7)}
      </g>
    </svg>
  )
}
