import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, mutate } from '../mock-db'
import { ServiceError } from '../mock-latency'
import { callRemote, saveRemote, setRemoteGym, toServiceError } from './sync'

/**
 * The real-backend save path, against a fake Supabase client that records requests.
 * (Runs in demo mode: saveRemote / callRemote are called directly.)
 */

type Call = { table: string; op: string; payload?: unknown; match?: unknown }
const calls: Call[] = []
let failNext: { code: string; message: string } | null = null

function builder(table: string) {
  const call: Call = { table, op: 'select' }
  const result = () => {
    calls.push(call)
    const error = failNext
    failNext = null
    // Loads return no rows; writes "affect" one row.
    return Promise.resolve(error ? { data: null, error } : { data: call.op === 'select' ? [] : [{ id: 'x' }], error: null })
  }
  const chain: Record<string, unknown> = {
    select: () => chain,
    order: () => chain,
    range: () => result(),
    insert: (payload: unknown) => {
      Object.assign(call, { op: 'insert', payload })
      return result()
    },
    update: (payload: unknown) => {
      Object.assign(call, { op: 'update', payload })
      return chain
    },
    delete: () => {
      call.op = 'delete'
      return chain
    },
    match: (match: unknown) => {
      call.match = match
      return { select: () => result() }
    },
  }
  return chain
}

const fake = {
  from: (table: string) => builder(table),
  rpc: (name: string, args: unknown) => {
    calls.push({ table: name, op: 'rpc', payload: args })
    const error = failNext
    failNext = null
    return Promise.resolve(error ? { data: null, error } : { data: { id: 'new' }, error: null })
  },
}

vi.mock('@/lib/supabase', () => ({ getSupabase: () => fake }))

beforeEach(() => {
  calls.length = 0
  failNext = null
  setRemoteGym('gym-1')
})

describe('saveRemote', () => {
  it('sends only the change, with the gym id on owner inserts', async () => {
    await saveRemote(() =>
      mutate((draft) => {
        draft.expenses.push({ id: 'e-new', category: 'other', description: 'Chalk', amount: { amountMinor: 50000, currency: 'INR' }, spentOn: '2026-12-10', method: 'cash' })
      }),
    )
    expect(calls).toEqual([
      { table: 'expenses', op: 'insert', payload: [expect.objectContaining({ id: 'e-new', amount_minor: 50000, currency: 'INR', gym_id: 'gym-1' })] },
    ])
  })

  it('updates only changed columns of the changed row', async () => {
    const member = db().members[0]!
    await saveRemote(() =>
      mutate((draft) => {
        draft.members[0]!.phone = '+91 90000 00000'
      }),
    )
    expect(calls).toEqual([{ table: 'members', op: 'update', payload: { phone: '+91 90000 00000' }, match: { id: member.id } }])
  })

  it('undoes the local change and explains the refusal when the database says no', async () => {
    failNext = { code: '23505', message: 'duplicate key value violates unique constraint "attendance_one_open_visit"' }
    const save = saveRemote(() =>
      mutate((draft) => {
        draft.attendance.push({ id: 'att-x', memberId: 'm01', checkInAt: '2026-12-10T18:00:00+05:30', checkOutAt: null, method: 'manual' })
      }),
    )
    await expect(save).rejects.toThrow('This member is already checked in.')
    // Undone locally, then reloaded from the database (a save can fail half way).
    expect(db().attendance.some((record) => record.id === 'att-x')).toBe(false)
    expect(calls.map((call) => `${call.op} ${call.table}`)).toContain('insert attendance')
    expect(calls.filter((call) => call.op === 'select').length).toBeGreaterThan(30)
  })

  it('passes validation errors through without calling the database', async () => {
    await expect(
      saveRemote(() => {
        throw new ServiceError('Please fix the highlighted fields.', { name: 'Required' })
      }),
    ).rejects.toMatchObject({ fieldErrors: { name: 'Required' } })
    expect(calls).toEqual([])
  })
})

describe('callRemote', () => {
  it('runs the service checks first and never calls the database when they fail', async () => {
    const validate = () => {
      throw new ServiceError('Confirm the money arrived.')
    }
    await expect(callRemote((sb) => sb.rpc('approve_payment', {}), validate)).rejects.toThrow('Confirm the money arrived.')
    expect(calls).toEqual([])
  })

  it('does not apply the dry run locally', async () => {
    await callRemote(
      (sb) => sb.rpc('record_payment', {}),
      () =>
        mutate((draft) => {
          draft.expenses.push({ id: 'dry', category: 'other', description: 'x', amount: { amountMinor: 1, currency: 'INR' }, spentOn: '2026-12-10', method: 'cash' })
        }),
    )
    expect(calls[0]).toMatchObject({ table: 'record_payment', op: 'rpc' })
    // Data was reloaded from the (empty) fake database; the dry-run expense never existed.
    expect(db().expenses.some((expense) => expense.id === 'dry')).toBe(false)
  })
})

describe('toServiceError', () => {
  it.each([
    [{ code: 'P0001', message: 'Only payments waiting for review can be approved.' }, 'Only payments waiting for review can be approved.'],
    [{ code: '42501', message: 'permission denied for table payments' }, 'You do not have permission to do that.'],
    [{ code: '23P01', message: 'conflicting key value violates exclusion constraint' }, 'This membership term overlaps another term for the same member.'],
    [{ message: 'new row violates row-level security policy for table "members"' }, 'You do not have permission to do that.'],
    [{ code: 'XX000', message: 'internal details that must not be shown' }, 'The server could not complete this request. Please try again.'],
  ])('%o', (error, message) => {
    expect(toServiceError(error).message).toBe(message)
  })

  it('reports network failures plainly', () => {
    expect(toServiceError(new TypeError('Failed to fetch')).message).toMatch(/reach the server/)
  })
})
