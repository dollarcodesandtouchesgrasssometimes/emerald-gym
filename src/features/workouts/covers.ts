/**
 * Cover photo for a workout or program, picked from its name. Licensed local photos
 * (docs/ASSET_LICENSES.md); anything unmatched gets the strength cover.
 */
const covers: [RegExp, string][] = [
  [/condition|circuit|hiit|box/i, '/images/cat-conditioning.webp'],
  [/cardio|run|bike|endurance|general/i, '/images/cat-cardio.webp'],
  [/mobility|stretch|yoga|core/i, '/images/cat-mobility.webp'],
]

export function workoutCover(name: string): string {
  return covers.find(([pattern]) => pattern.test(name))?.[1] ?? '/images/cat-strength.webp'
}
