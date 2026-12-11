import * as fitness from '@/mocks/fitness'
import * as gym from '@/mocks/gym'
import { brand } from '@/config/brand'
import { DEMO_MEMBER_IDS } from '@/mocks/anchor'
import { minorUnitFactor } from '@/lib/format'
import { readStorage, removeStorage, writeStorage } from './storage'
import { getSettings } from '@/store/settings'
import { createStore } from '@/store/create-store'
import type { Money } from '@/types/common'
import type { ProgressPhoto } from '@/types/fitness'

/**
 * The in-memory "database" behind every service while there is no backend.
 *
 * - Starts from the seed data in `mocks/`.
 * - Every change goes through `mutate()`, which notifies subscribers, so every screen
 *   showing related data refreshes (approve a payment and the dashboard, member profile
 *   and analytics all update).
 * - It is deliberately NOT saved to localStorage: the project rule is that personal data
 *   (and member records are personal data, even fake ones, once someone imports a real
 *   CSV) never goes into browser storage. Demo changes reset on reload.
 *
 * With Supabase, this file disappears: services query the database instead, and
 * realtime subscriptions (or refetch-after-mutation) replace the change notifications.
 */

function isMoney(value: unknown): value is Money {
  return typeof value === 'object' && value !== null && 'amountMinor' in value && 'currency' in value
}

/**
 * Seed amounts are written in INR. When the business currency is different, re-label
 * them (₹2,500 becomes $2,500): sample data stays readable without fake exchange rates.
 */
function relabelCurrency<T>(value: T, currency: string): T {
  const factor = minorUnitFactor(currency) / minorUnitFactor('INR')
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (isMoney(node)) return { amountMinor: Math.round(node.amountMinor * factor), currency }
    if (typeof node === 'object' && node !== null) return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, walk(child)]))
    return node
  }
  return currency === 'INR' ? value : (walk(value) as T)
}

function createSeed() {
  const seed = structuredClone({
    members: gym.members,
    membershipPlans: gym.membershipPlans,
    memberships: gym.memberships,
    payments: gym.payments,
    attendance: gym.attendance,
    trainers: gym.trainers,
    expenses: gym.expenses,
    announcements: gym.announcements,
    automationRules: gym.automationRules,
    deliveries: gym.deliveries,
    exercises: fitness.exercises,
    workoutRoutines: fitness.workoutRoutines,
    workoutSessions: fitness.workoutSessions,
    foods: fitness.foods,
    nutritionTargets: fitness.nutritionTargets,
    nutritionLog: fitness.nutritionLog,
    waterLog: fitness.waterLog,
    savedMeals: fitness.savedMeals,
    plannedMeals: fitness.plannedMeals,
    fitnessProfiles: fitness.fitnessProfiles,
    bodyMeasurements: fitness.bodyMeasurements,
    assistantConversations: fitness.assistantConversations,
    /** Never persisted (see the demo persistence notes below). */
    progressPhotos: [] as ProgressPhoto[],
    workoutTemplates: fitness.workoutTemplates,
    nutritionTemplates: fitness.nutritionTemplates,
    templateAssignments: fitness.templateAssignments,
    /** Member inbox: ids of notifications each member has read. */
    inboxReads: {} as Record<string, string[]>,
  })
  return relabelCurrency(seed, getSettings().regional.currency)
}

export type MockDatabase = ReturnType<typeof createSeed>

/** Read the current data. Treat it as read-only; change data only through `mutate`. */
export function db(): MockDatabase {
  return store.get().data
}

/**
 * Apply a change to a copy of the data, then notify every subscriber. If `change`
 * throws (a validation error), nothing is changed.
 */
export function mutate<T>(change: (draft: MockDatabase) => T): T {
  const draft = structuredClone(store.get().data)
  const result = change(draft)
  store.set({ data: draft, version: store.get().version + 1 })
  return result
}

/** Restore the original sample data (in the current business currency). */
export function resetDemoData(): void {
  clearDemoFitness()
  store.set({ data: createSeed(), version: store.get().version + 1 })
}

// --- Demo persistence for fictional fitness records --------------------------------

/**
 * Member fitness logs (food diary, workouts, weights...) are what members create every
 * day, so losing them on every reload would make the demo useless. They are saved in
 * localStorage, but ONLY for the fictional sample members below and ONLY these tables.
 * Membership, payment and contact records are never saved, and progress photos are not
 * part of this database at all. With Supabase, this whole section is deleted.
 */
// Bump the version when saved row shapes change; older saves are dropped, not half-loaded.
const DEMO_FITNESS_KEY = `${brand.id}:demo-fitness:v2`
const OLD_DEMO_FITNESS_KEYS = [`${brand.id}:demo-fitness:v1`]
const FITNESS_TABLES = ['foods', 'nutritionLog', 'waterLog', 'nutritionTargets', 'fitnessProfiles', 'savedMeals', 'plannedMeals', 'workoutRoutines', 'workoutSessions', 'bodyMeasurements', 'assistantConversations'] as const
type FitnessTable = (typeof FITNESS_TABLES)[number]

/** Records in a table that belong to a fictional demo member (custom foods use createdByMemberId). */
function demoRows(_table: FitnessTable, rows: readonly object[]): object[] {
  return rows.filter((row) => {
    if (typeof row !== 'object' || row === null) return false
    const owner = 'createdByMemberId' in row ? row.createdByMemberId : 'memberId' in row ? row.memberId : null
    return typeof owner === 'string' && DEMO_MEMBER_IDS.includes(owner)
  })
}

function restoreDemoFitness(data: MockDatabase): MockDatabase {
  OLD_DEMO_FITNESS_KEYS.forEach(removeStorage)
  const raw = readStorage(DEMO_FITNESS_KEY)
  if (!raw) return data
  try {
    const saved = JSON.parse(raw) as Partial<Record<FitnessTable, object[]>>
    for (const table of FITNESS_TABLES) {
      const rows = saved[table]
      if (!Array.isArray(rows)) continue
      const kept = (data[table] as object[]).filter((row) => !demoRows(table, [row]).length)
      ;(data[table] as object[]) = [...kept, ...demoRows(table, rows)]
    }
  } catch (error) {
    // Outdated or corrupt demo data: start from the seed.
    if (import.meta.env.DEV) console.warn('Saved demo fitness data was ignored.', error)
  }
  return data
}

let saveTimer: ReturnType<typeof setTimeout> | undefined
function scheduleDemoFitnessSave() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const data = store.get().data
    const snapshot = Object.fromEntries(FITNESS_TABLES.map((table) => [table, demoRows(table, data[table] as object[])]))
    writeStorage(DEMO_FITNESS_KEY, JSON.stringify(snapshot))
  }, 400)
}

function clearDemoFitness() {
  clearTimeout(saveTimer)
  removeStorage(DEMO_FITNESS_KEY)
}

// Created after the persistence helpers above, because creating it reads saved demo data.
const store = createStore<{ data: MockDatabase; version: number }>(() => ({ data: restoreDemoFitness(createSeed()), version: 0 }))
store.subscribe(scheduleDemoFitnessSave)

/** Restores the sample fitness records of one demo member (the member's "reset my data" button). */
export function resetMemberFitnessData(memberId: string): void {
  const seed = createSeed()
  mutate((draft) => {
    for (const table of FITNESS_TABLES) {
      const own = (row: object) => demoRows(table, [row]).length > 0 && ('createdByMemberId' in row ? row.createdByMemberId : (row as { memberId: string }).memberId) === memberId
      ;(draft[table] as object[]) = [...(draft[table] as object[]).filter((row) => !own(row)), ...(seed[table] as object[]).filter(own)]
    }
    draft.progressPhotos = draft.progressPhotos.filter((photo) => photo.memberId !== memberId)
  })
}

/** Changes every time data changes. `useAsync` uses it to refresh screens automatically. */
export function useDataVersion(): number {
  return store.useStore().version
}

/** Short random id with a readable prefix, e.g. newId('pay') -> 'pay-k3j9x2ab'. */
export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}
