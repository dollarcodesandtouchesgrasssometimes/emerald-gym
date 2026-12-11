// End-to-end check of the app's real-backend services against the real migrations.
//
// The app's own service code (src/services, VITE_DATA_SOURCE=supabase) runs in Node through
// Vite. Its Supabase client is replaced by a small stand-in that turns each API request into
// SQL on an embedded PostgreSQL (PGlite), as the signed-in user, with row-level security on.
// So every write the screens would make is checked by the real policies, constraints and
// database functions. Never touches a remote project.
//
//   npm install --no-save @electric-sql/pglite     (once; not a project dependency)
//   node supabase/tests/app-e2e.mjs .

import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'
import { migratedDb } from './migrate.mjs'

const root = resolve(process.argv[2] ?? '.')
const db = await migratedDb(root, { seed: true })

// --- A stand-in for the Supabase client (the parts the services use) ---------------------------
let currentUser = null
const setofFunctions = new Set(['log_planned_meals', 'issue_check_in_token'])
const ident = (name) => `"${String(name).replace(/"/g, '""')}"`

async function asUser(sql, params) {
  let rows
  await db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: currentUser, role: 'authenticated' })])
    await tx.query('set local role authenticated')
    rows = (await tx.query(sql, params)).rows
  })
  return rows
}
const run = async (sql, params) => {
  try {
    return { data: await asUser(sql, params), error: null }
  } catch (e) {
    return { data: null, error: { code: e.code, message: e.message, details: e.detail ?? null } }
  }
}
const json = (rows) => rows.map((row) => row.j)

function query(table) {
  const state = { op: 'select', filters: [], order: null, range: null, payload: null, returning: null, single: null }
  const where = (params) => (state.filters.length ? ' where ' + state.filters.map(([column, value]) => { params.push(value); return `t.${ident(column)} = $${params.length}` }).join(' and ') : '')
  const exec = async () => {
    const params = []
    if (state.op === 'select') {
      let sql = `select to_jsonb(t) j from public.${ident(table)} t${where(params)}`
      if (state.order) sql += ` order by t.${ident(state.order)}`
      if (state.range) sql += ` limit ${state.range[1] - state.range[0] + 1} offset ${state.range[0]}`
      const result = await run(sql, params)
      if (result.error) return result
      const rows = json(result.data)
      if (state.single === 'single') return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { code: 'PGRST116', message: 'not one row' } }
      if (state.single === 'maybe') return { data: rows[0] ?? null, error: null }
      return { data: rows, error: null }
    }
    if (state.op === 'insert') {
      const rows = Array.isArray(state.payload) ? state.payload : [state.payload]
      const columns = [...new Set(rows.flatMap(Object.keys))].map(ident).join(', ')
      params.push(JSON.stringify(rows))
      return run(`insert into public.${ident(table)} (${columns}) select ${columns} from jsonb_populate_recordset(null::public.${ident(table)}, $1::jsonb)`, params).then((r) => (r.error ? r : { data: null, error: null }))
    }
    const returning = state.returning ? ` returning to_jsonb(t) j` : ''
    if (state.op === 'update') {
      params.push(JSON.stringify(state.payload))
      const set = Object.keys(state.payload).map((column) => `${ident(column)} = r.${ident(column)}`).join(', ')
      const result = await run(`update public.${ident(table)} t set ${set} from jsonb_populate_record(null::public.${ident(table)}, $1::jsonb) r${where(params)}${returning}`, params)
      return result.error ? result : { data: json(result.data), error: null }
    }
    const result = await run(`delete from public.${ident(table)} t${where(params)}${returning}`, params)
    return result.error ? result : { data: json(result.data), error: null }
  }
  const builder = {
    select: (columns) => { if (state.op !== 'select') state.returning = columns ?? '*'; return builder },
    insert: (payload) => { state.op = 'insert'; state.payload = payload; return builder },
    update: (payload) => { state.op = 'update'; state.payload = payload; return builder },
    delete: () => { state.op = 'delete'; return builder },
    eq: (column, value) => { state.filters.push([column, value]); return builder },
    match: (object) => { Object.entries(object).forEach((entry) => state.filters.push(entry)); return builder },
    order: (column) => { state.order = column; return builder },
    range: (from, to) => { state.range = [from, to]; return builder },
    single: () => { state.single = 'single'; return builder },
    maybeSingle: () => { state.single = 'maybe'; return builder },
    then: (resolve, reject) => exec().then(resolve, reject),
  }
  return builder
}

async function rpc(name, args = {}) {
  const entries = Object.entries(args).filter(([, value]) => value !== undefined)
  const params = entries.map(([, value]) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? JSON.stringify(value) : Array.isArray(value) && typeof value[0] === 'object' ? JSON.stringify(value) : value))
  const list = entries.map(([key], index) => `${ident(key)} => $${index + 1}`).join(', ')
  const result = await run(`select to_jsonb(r) j from public.${ident(name)}(${list}) r`, params)
  if (result.error) return result
  const rows = json(result.data)
  return { data: setofFunctions.has(name) ? rows : rows[0] ?? null, error: null }
}

const storage = { from: () => ({ upload: async () => ({ data: {}, error: null }), remove: async () => ({ data: [], error: null }), createSignedUrls: async (paths) => ({ data: paths.map((path) => ({ path, signedUrl: `https://signed.invalid/${path}` })), error: null }) }) }
globalThis.__emeraldFakeSupabase = { from: query, rpc, storage }

// --- Load the app's services with the real-backend switch on ------------------------------------
process.env.VITE_DATA_SOURCE = 'supabase'
// Never reach a real project from this test, even if .env.local is filled in.
process.env.VITE_SUPABASE_URL = 'http://localhost:1'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test'
const fakeModule = '\0fake-supabase'
const vite = await createServer({
  root,
  configFile: join(root, 'vite.config.ts'),
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
  plugins: [{
    name: 'fake-supabase',
    enforce: 'pre',
    // Runs after the @/ alias, so match the resolved file too.
    resolveId: (id) => (/(^@\/lib\/supabase|[\\/]src[\\/]lib[\\/]supabase(\.ts)?)$/.test(id) ? fakeModule : null),
    load: (id) => (id === fakeModule ? 'export const getSupabase = () => globalThis.__emeraldFakeSupabase; export const loadSupabase = async () => globalThis.__emeraldFakeSupabase; export const isSupabaseConfigured = () => true' : null),
  }],
})
const load = (path) => vite.ssrLoadModule(path)
const [sync, mockDb, members, memberships, payments, memberPortal, attendance, nutrition, workouts, body, fitness, expenses, settings, messaging] = await Promise.all(
  ['remote/sync', 'mock-db', 'members', 'memberships', 'payments', 'member-portal', 'attendance', 'nutrition', 'workouts', 'body-progress', 'fitness', 'expenses', 'settings', 'messaging'].map((name) => load(`/src/services/${name}.ts`)),
)

// --- Accounts -------------------------------------------------------------------------------------
let passed = 0
let failed = 0
const results = []
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`) }
const rejects = async (promise, pattern) => { try { await promise; return 'no error' } catch (e) { return pattern.test(e.message) ? true : e.message } }
const one = async (sql, params) => (await db.query(sql, params)).rows[0]

const gymId = (await one('select id from gyms')).id
async function user(email, role, extra = {}) {
  const id = randomUUID()
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email])
  if (role) await db.query('insert into profiles (id, gym_id, role, member_id, display_name) values ($1, $2, $3, $4, $5)', [id, gymId, role, extra.member ?? null, email])
  return id
}
async function signIn(id) {
  currentUser = id
  const claimed = await rpc('claim_member_account')
  if (claimed.error) throw new Error(claimed.error.message)
  sync.setRemoteGym(claimed.data.gym_id)
  await settings.loadSettings()
  await sync.loadRemoteData()
  return claimed.data
}
const data = () => mockDb.db()

const demoMember = (await one(`select m.id from members m join body_measurements b on b.member_id = m.id limit 1`)).id
const owner = await user('owner@example.test', 'owner')
const memberUser = await user('member1@example.test', 'member', { member: demoMember })

// --- Owner workflows --------------------------------------------------------------------------------
await signIn(owner)
check('owner loads the whole gym (members, plans, payments)', data().members.length > 20 && data().membershipPlans.length > 0 && data().payments.length > 0)
check('owner never loads private fitness data', data().bodyMeasurements.length === 0 && data().workoutSessions.length === 0 && data().nutritionLog.length === 0)

const created = await members.createMember({ firstName: 'Test', lastName: 'Person', email: 'test.person@example.test', phone: '+91 98000 11111', gender: 'female', dateOfBirth: '1995-04-02', goal: 'general_fitness', trainerId: null, emergencyContactName: 'Kin', emergencyContactPhone: '+91 98000 22222', notes: 'Prefers morning sessions' })
check('owner creates a member (saved in the database)', (await one('select count(*)::int n from members where id = $1', [created.id])).n === 1)
check('owner notes are saved in the owner-only table', (await one('select notes from member_notes where member_id = $1', [created.id]))?.notes === 'Prefers morning sessions')

const plan = data().membershipPlans.find((item) => item.isActive)
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const term = await memberships.assignMembership({ memberId: created.id, planId: plan.id, startDate: today, discountPercent: 0, payment: null })
check('owner assigns a membership', (await one('select count(*)::int n from memberships where id = $1', [term.id])).n === 1)
check('overlapping membership is refused by the database', (await rejects(memberships.assignMembership({ memberId: created.id, planId: plan.id, startDate: today, discountPercent: 0, payment: null }), /overlap/i)) === true)

const paid = await payments.recordPayment({ membershipId: term.id, amountMajor: 0, method: 'cash', reference: '', settlementVerified: true, notes: '' }, () => Math.min(100000, term.price.amountMinor))
check('owner records a cash payment through record_payment (receipt issued)', /^EG-R-\d+$/.test(paid.receiptNumber ?? '') && paid.status === 'paid', JSON.stringify(paid))
check('overpayment is refused', (await rejects(payments.recordPayment({ membershipId: term.id, amountMajor: 0, method: 'cash', reference: '', settlementVerified: true, notes: '' }, () => term.price.amountMinor * 10), /more than/i)) === true)

const visit = await attendance.checkIn(created.id, 'manual')
check('owner checks a member in (check_in_member)', Boolean(visit.id) && visit.memberId === created.id)
check('duplicate check-in is refused', (await rejects(attendance.checkIn(created.id, 'manual'), /already checked in/i)) === true)
await attendance.checkOut(visit.id)
check('owner checks the member out', (await one('select check_out_at from attendance where id = $1', [visit.id])).check_out_at !== null)

await expenses.saveExpense({ category: 'other', description: 'E2E chalk', amountMajor: 450, currency: 'INR', spentOn: today, method: 'cash' }, (major) => major * 100)
check('owner records an expense', (await one(`select count(*)::int n from expenses where description = 'E2E chalk'`)).n === 1)

const workoutTemplate = data().workoutTemplates[0]
await fitness.assignTemplate('workout', workoutTemplate.id, [demoMember], null)
check('owner assigns a workout plan', (await one(`select count(*)::int n from template_assignments where member_id = $1 and kind = 'workout' and workout_template_id = $2`, [demoMember, workoutTemplate.id])).n === 1)

await members.inviteMemberToApp(created.id)
check('owner invites the new member to the app', (await one('select app_invited_at from members where id = $1', [created.id])).app_invited_at !== null)

await settings.saveSettings((current) => ({ ...current, features: { ...current.features, aiAssistant: false } }))
check('owner saves a feature flag to the database', (await one('select feature_flags from gym_settings where gym_id = $1', [gymId])).feature_flags.aiAssistant === false)

// --- Member workflows ----------------------------------------------------------------------------
await signIn(memberUser)
check('member sees only their own member record', data().members.length === 1 && data().members[0].id === demoMember)
check('member never receives the owner notes', data().members[0].notes === '')
await db.query(`update attendance set check_out_at = greatest(now(), check_in_at + interval '1 minute') where member_id = $1 and check_out_at is null`, [demoMember])
const qrCode = await attendance.issueCheckInCode('ignored')
check('member app gets a one-time check-in code', /^EGQR1\.[0-9a-f]{64}$/.test(qrCode.token) && qrCode.expiresAt !== null, JSON.stringify(qrCode))
await memberPortal.saveNotificationPreferences(demoMember, { membershipReminders: true, activityReminders: false, announcements: true })
check('member saves notification preferences', (await one('select activity_reminders from member_preferences where member_id = $1', [demoMember]))?.activity_reminders === false)
check('member sees the owner-assigned workout plan', data().templateAssignments.some((item) => item.kind === 'workout' && item.templateId === workoutTemplate.id))
check('member loads own fitness data', data().bodyMeasurements.length > 0)
check('member cannot see trainer pay', data().trainers.every((trainer) => trainer.salaryHidden))

const renewalPlan = data().membershipPlans.find((item) => item.isActive)
const renewal = await memberPortal.requestRenewal(demoMember, renewalPlan.id)
check('member books a renewal (request_renewal)', renewal.memberId === demoMember && renewal.startDate > today)
const reference = `E2E${Date.now()}`.slice(0, 20)
const claim = await memberPortal.submitManualPayment(demoMember, { membershipId: renewal.id, method: 'upi', reference, proof: { fileName: 'proof.png', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' } })
check('member submits a UPI payment for review', claim.status === 'under_review' && claim.proof?.storagePath?.startsWith(`${gymId}/${demoMember}/`), JSON.stringify(claim.proof))
check('a second claim while one is under review is refused', (await rejects(memberPortal.submitManualPayment(demoMember, { membershipId: renewal.id, method: 'upi', reference: `${reference}X`, proof: null }), /already being verified/i)) === true)
check('member cannot approve their own payment', (await rejects(payments.approvePayment(claim.id, { settlementVerified: true, note: '' }), /owner|permission/i)) === true)

const food = data().foods.find((item) => !item.createdByMemberId)
const entry = await nutrition.addDiaryEntry(demoMember, { date: today, meal: 'breakfast', foodId: food.id, servings: 1.5 })
check('member logs food', (await one('select servings from nutrition_log_entries where id = $1', [entry.id]))?.servings == 1.5)
const planned = await nutrition.savePlannedMeal(demoMember, { date: today, meal: 'dinner', name: 'E2E dinner', items: [{ foodId: food.id, servings: 1 }] })
const firstLog = await nutrition.logPlannedMeals(demoMember, [planned.id])
const secondLog = await nutrition.logPlannedMeals(demoMember, [planned.id])
check('a planned meal is logged once (second attempt skipped)', firstLog.added === 1 && secondLog.added === 0 && secondLog.skipped === 1, JSON.stringify([firstLog, secondLog]))
currentUser = memberUser
const duplicateLog = await query('nutrition_log_entries').insert({ id: randomUUID(), member_id: demoMember, gym_id: gymId, entry_date: today, meal: 'dinner', food_id: food.id, servings: 1, planned_item_id: planned.items[0].id })
check('...and the database refuses a duplicate planned log', duplicateLog.error?.code === '23505')
await nutrition.addWater(demoMember, today, 500)
check('member logs water', (await one(`select count(*)::int n from water_log_entries where member_id = $1 and entry_date = $2`, [demoMember, today])).n >= 1)

const active = data().workoutSessions.find((item) => !item.completedAt)
if (active) await workouts.discardSession(demoMember, active.id)
const routine = data().workoutRoutines[0]
const session = await workouts.startSession(demoMember, { routineId: routine.id })
const firstSet = session.exercises[0].sets[0]
await workouts.updateSessionSet(demoMember, session.id, 0, firstSet.id, { reps: 8, weightKg: 40, completed: true })
check('member logs a set (saved atomically with its session)', (await one('select reps, completed from session_sets where id = $1', [firstSet.id]))?.completed === true)
check('a second active workout is refused by the app', (await rejects(workouts.startSession(demoMember, { empty: true }), /finish or discard/i)) === true)
currentUser = memberUser
const second = await query('workout_sessions').insert({ id: randomUUID(), member_id: demoMember, gym_id: gymId, name: 'Sneaky' })
check('...and by the database', second.error?.code === '23505')
await workouts.finishSession(demoMember, session.id, 'E2E session')
check('member finishes the workout', (await one('select completed_at from workout_sessions where id = $1', [session.id])).completed_at !== null)

const pastDay = new Date(Date.now() - 86400000 * 3).toISOString().slice(0, 10)
await body.saveBodyEntry(demoMember, { measuredOn: pastDay, weightKg: 70.4, bodyFatPercent: null, waistCm: null, chestCm: null, hipsCm: null, armCm: null, thighCm: null, shouldersCm: null })
check('member logs weight', Number((await one('select weight_kg from body_measurements where member_id = $1 and measured_on = $2', [demoMember, pastDay]))?.weight_kg) === 70.4)
await body.addProgressPhoto(demoMember, { takenOn: today, pose: 'front', dataUrl: 'data:image/jpeg;base64,/9j/4AAQ', note: '' })
const progress = await body.getBodyProgress(demoMember)
check('member saves a private progress photo (signed URL to view)', progress.photos.some((photo) => photo.storagePath?.startsWith(`${demoMember}/`) && photo.dataUrl.startsWith('https://signed.invalid/')))

// Persistence: a fresh load (another device / after reload) shows the same data.
mockDb.replaceData({ ...data(), nutritionLog: [], waterLog: [] })
await sync.loadRemoteData()
check('data survives a reload (comes back from the database)', data().nutritionLog.some((item) => item.id === entry.id))

// --- Owner sees the member's changes ----------------------------------------------------------------
await signIn(owner)
const pending = data().payments.find((item) => item.id === claim.id)
check('owner sees the claim under review', pending?.status === 'under_review')
check('approval without settlement check is refused', (await rejects(payments.approvePayment(claim.id, { settlementVerified: false, note: '' }), /money actually reached|settlement/i)) === true)
const approved = await payments.approvePayment(claim.id, { settlementVerified: true, note: 'Seen in bank app' })
check('owner approves after confirming the money arrived', approved.status === 'paid' && /^EG-R-/.test(approved.receiptNumber ?? ''))
check('owner cannot read the member\'s progress photos or diary', data().progressPhotos.length === 0 && data().nutritionLog.length === 0)
const qrVisit = await attendance.checkInWithCode(qrCode.token)
check('front desk checks the member in with the code', qrVisit.memberId === demoMember && qrVisit.method === 'qr')
check('the same code cannot be used twice', (await rejects(attendance.checkInWithCode(qrCode.token), /already used/i)) === true)
const expiryRule = data().automationRules.find((rule) => rule.kind === 'membership_expiry')
await messaging.saveAutomationRule({ ...expiryRule, offsetDays: 40 })
await messaging.setRuleEnabled(expiryRule.id, true)
const firstRun = await messaging.runRuleNow(expiryRule.id)
const secondRun = await messaging.runRuleNow(expiryRule.id)
check('owner runs the expiry reminders (in-app messages recorded)', firstRun.recipients > 0 && firstRun.deliveries.some((item) => item.channel === 'in_app'), JSON.stringify(firstRun.recipients))
check('running the rule again sends nobody a second reminder', secondRun.recipients === 0)

await signIn(memberUser)
check('member sees the payment as paid', data().payments.find((item) => item.id === claim.id)?.status === 'paid')
check('member loads only their own automation messages', data().memberNotifications.every((item) => item.memberId === demoMember))
const inbox = await memberPortal.getMemberInbox(demoMember)
check('automation messages appear in the member inbox', data().memberNotifications.every((item) => inbox.items.some((entry) => entry.id === `notif:${item.id}`)))
check('member sees the flag the owner turned off', (await import('node:util')).isDeepStrictEqual(false, (await load('/src/store/settings.ts')).getSettings().features.aiAssistant))

// --- Invitation and archived access -------------------------------------------------------------------
const newcomer = await user('test.person@example.test', null)
const linked = await signIn(newcomer)
check('invited member signs up and is linked to their record', linked.member_id === created.id && data().members.length === 1)

await signIn(owner)
await members.archiveMember(created.id)
await signIn(newcomer)
check('archived member loses access to their records', data().members.length === 0)

// --- Privilege escalation through the API ---------------------------------------------------------------
currentUser = memberUser
const escalate = await query('profiles').update({ role: 'owner' }).match({ id: memberUser }).select('id')
check('member cannot make themselves owner', Boolean(escalate.error) || escalate.data.length === 0)
const otherMember = (await one('select id from members where id <> $1 limit 1', [demoMember])).id
const peek = await query('members').select('*').eq('id', otherMember)
check('member cannot read another member', peek.data?.length === 0)
const forge = await query('payments').insert({ id: randomUUID(), gym_id: gymId, member_id: demoMember, membership_id: renewal.id, amount_minor: 1, currency: 'INR', method: 'cash', channel: 'cash', status: 'paid', recorded_by: 'owner' })
check('member cannot insert a paid payment', Boolean(forge.error))

await vite.close()
console.log(results.join('\n'))
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
