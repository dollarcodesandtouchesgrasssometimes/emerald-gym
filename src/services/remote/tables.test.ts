import { describe, expect, it } from 'vitest'
import { db } from '../mock-db'
import { diffRows } from './sync'
import { fromRows, TABLES, toRows, type Row } from './tables'

/** What the database would return for the app's rows: session exercises and sets as real tables. */
function asDatabaseTables(rows: Record<string, Row[]>): Record<string, Row[]> {
  const sessionExercises: Row[] = []
  const sessionSets: Row[] = []
  for (const { session_id, exercises } of rows.session_exercises as { session_id: string; exercises: { exerciseId: string; restSeconds: number; sets: Row[] }[] }[]) {
    exercises.forEach((exercise, position) => {
      const id = `${session_id}:${position}`
      sessionExercises.push({ id, session_id, position, exercise_id: exercise.exerciseId, rest_seconds: exercise.restSeconds })
      exercise.sets.forEach((set, setIndex) =>
        sessionSets.push({ id: set.id, session_exercise_id: id, set_index: setIndex, reps: set.reps, weight_kg: set.weightKg, duration_minutes: set.durationMinutes, completed: set.completed }),
      )
    })
  }
  return { ...rows, session_exercises: sessionExercises, session_sets: sessionSets, profiles: [{ id: 'u1', member_id: 'm01' }], member_notifications: [] }
}

describe('database mapping', () => {
  it('loading what was saved gives back the same rows (no phantom changes)', () => {
    const rows = toRows(db())
    const loaded = fromRows(asDatabaseTables(rows))
    expect(toRows(loaded)).toEqual(rows)
    expect(diffRows(rows, toRows(loaded))).toEqual([])
  })

  it('maps nested app records onto their own tables', () => {
    const data = db()
    const rows = toRows(data)
    const withProof = data.payments.find((payment) => payment.proof)!
    expect(rows.payment_proofs.find((row) => row.payment_id === withProof.id)).toMatchObject({ file_name: withProof.proof!.fileName, member_id: withProof.memberId })
    expect(rows.planned_meal_items.length).toBe(data.plannedMeals.reduce((sum, meal) => sum + meal.items.length, 0))
    expect(rows.memberships[0]).toMatchObject({ price_minor: data.memberships[0]!.price.amountMinor, currency: data.memberships[0]!.price.currency })
    expect(fromRows(asDatabaseTables(rows)).linkedMemberIds).toEqual(['m01'])
  })

  it('every mapped table has a sync spec', () => {
    expect(Object.keys(toRows(db())).sort()).toEqual(TABLES.map((table) => table.name).sort())
  })

  it('treats a trainer without visible pay as unknown, not zero', () => {
    const rows = asDatabaseTables(toRows(db()))
    const loaded = fromRows({ ...rows, trainer_compensation: [] })
    expect(loaded.trainers.every((trainer) => trainer.salaryHidden)).toBe(true)
    // ...and saving such data never writes a zero salary.
    expect(toRows(loaded).trainer_compensation).toEqual([])
  })
})

describe('diffRows', () => {
  const before = { water_log_entries: [{ id: 'a', millilitres: 250 }, { id: 'b', millilitres: 500 }], notification_reads: [{ member_id: 'm', notification_key: 'k1' }] }

  it('finds inserts, changed columns and deletes', () => {
    const after = {
      water_log_entries: [{ id: 'a', millilitres: 300 }, { id: 'c', millilitres: 100 }],
      notification_reads: [{ member_id: 'm', notification_key: 'k1' }, { member_id: 'm', notification_key: 'k2' }],
    }
    const diffs = Object.fromEntries(diffRows(before, after).map((diff) => [diff.spec.name, diff]))
    expect(diffs.water_log_entries!.inserts).toEqual([{ id: 'c', millilitres: 100 }])
    expect(diffs.water_log_entries!.updates).toEqual([{ row: { id: 'a', millilitres: 300 }, changes: { millilitres: 300 } }])
    expect(diffs.water_log_entries!.deletes).toEqual([{ id: 'b', millilitres: 500 }])
    // Composite keys: only the new read mark is inserted.
    expect(diffs.notification_reads!.inserts).toEqual([{ member_id: 'm', notification_key: 'k2' }])
  })

  it('reports nothing when nothing changed', () => {
    expect(diffRows(before, structuredClone(before))).toEqual([])
  })
})
