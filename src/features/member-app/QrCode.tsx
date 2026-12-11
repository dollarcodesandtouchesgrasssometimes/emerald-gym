import { useMemo } from 'react'
import { encode } from 'uqr'

/** A real, scannable QR code drawn as SVG squares (no HTML injection, works offline). */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const { size, cells } = useMemo(() => {
    const qr = encode(value, { ecc: 'M', border: 2 })
    const list: [number, number][] = []
    qr.data.forEach((row, y) => row.forEach((dark, x) => dark && list.push([x, y])))
    return { size: qr.size, cells: list }
  }, [value])
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={className} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#000" />)}
    </svg>
  )
}
