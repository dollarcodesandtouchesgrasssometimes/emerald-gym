// Row-level security and business-rule checks for the migrations, run in an embedded
// PostgreSQL (PGlite) with stand-ins for Supabase's auth and storage schemas (bootstrap.sql).
// Never touches a remote project.
//
//   npm install --no-save @electric-sql/pglite     (once; not a project dependency)
//   node supabase/tests/security.mjs .
//
import { migratedDb } from './migrate.mjs'
import { randomUUID } from 'node:crypto'

const db = await migratedDb(process.argv[2], { seed: true })
let passed = 0, failed = 0
const results = []
function check(name, ok, detail = '') { if (ok) passed++; else failed++; results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + detail}`) }
const one = async (sql, params) => (await db.query(sql, params)).rows[0]

// --- accounts ---------------------------------------------------------------------------
const gymId = (await one('select id from gyms')).id
async function account(email, role, extra = {}) {
  const uid = randomUUID()
  await db.query('insert into auth.users (id, email) values ($1, $2)', [uid, email])
  await db.query('insert into profiles (id, gym_id, role, member_id, trainer_id, display_name) values ($1,$2,$3,$4,$5,$6)',
    [uid, extra.gym ?? gymId, role, extra.member ?? null, extra.trainer ?? null, email])
  return uid
}
const memberA = (await one(`select m.id, m.trainer_id from members m join body_measurements b on b.member_id = m.id limit 1`))
const memberB = (await one(`select id from members where id <> $1 and archived_at is null and id not in (select member_id from body_measurements) limit 1`, [memberA.id]))
const owner = await account('owner@example.test', 'owner')
const userA = await account('a@example.test', 'member', { member: memberA.id })
const userB = await account('b@example.test', 'member', { member: memberB.id })
const trainer = await account('t@example.test', 'trainer', { trainer: memberA.trainer_id })

// Runs fn as a signed-in user inside a transaction that is always rolled back.
async function as(uid, fn, role = 'authenticated') {
  let out
  try {
    await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(uid ? { sub: uid, role } : { role })])
      await tx.query(`set local role ${role}`)
      out = await fn({ q: async (s, p) => (await tx.query(s, p)).rows, one: async (s, p) => (await tx.query(s, p)).rows[0] })
      throw new Error('__rollback__')
    })
  } catch (e) { if (e.message !== '__rollback__') throw e }
  return out
}
const fails = async (uid, sql, params, pattern, role) => {
  try { await as(uid, (c) => c.q(sql, params), role); return 'no error' } catch (e) { return pattern ? (pattern.test(e.message) ? true : e.message) : true }
}
const count = (uid, tableName) => as(uid, (c) => c.one(`select count(*)::int n from ${tableName}`)).then((r) => r.n)

// --- isolation ------------------------------------------------------------------------------
check('member sees only own member row', (await count(userA, 'members')) === 1)
const ownPayments = await as(userA, (c) => c.q('select distinct member_id from payments'))
check('member sees only own payments', ownPayments.every((r) => r.member_id === memberA.id))
check('member B cannot see member A measurements', (await count(userB, 'body_measurements')) === 0)
check('member A sees own measurements', (await count(userA, 'body_measurements')) > 0)
check('owner sees all members', (await count(owner, 'members')) === (await one('select count(*)::int n from members')).n)
for (const t of ['body_measurements', 'workout_sessions', 'session_sets', 'nutrition_targets', 'fitness_profiles', 'planned_meals', 'water_log_entries', 'progress_photos', 'assistant_messages']) {
  check(`owner cannot read private ${t}`, (await count(owner, t)) === 0)
}
check('owner reads trainer pay; member cannot', (await count(owner, 'trainer_compensation')) > 0 && (await count(userA, 'trainer_compensation')) === 0)
check('member cannot read expenses or audit log', (await count(userA, 'expenses')) === 0 && (await count(userA, 'audit_log')) === 0)
check('anon has no table access', (await fails(null, 'select * from members', [], /permission denied/, 'anon')) === true)
check('anon cannot call RPCs', (await fails(null, 'select request_renewal($1)', [randomUUID()], /permission denied/, 'anon')) === true)

// --- privilege escalation -------------------------------------------------------------------
check('member cannot change own role', (await fails(userA, `update profiles set role = 'owner' where id = $1`, [userA], /permission denied/)) === true)
check('member cannot change own gym', (await fails(userA, `update profiles set gym_id = $2 where id = $1`, [userA, randomUUID()], /permission denied/)) === true)
check('member can change own display name', (await as(userA, (c) => c.q(`update profiles set display_name = 'Me' where id = $1 returning id`, [userA]))).length === 1)
check('member cannot insert a profile', (await fails(userA, `insert into profiles (id, gym_id, role) values ($1, $2, 'owner')`, [randomUUID(), gymId], /permission denied/)) === true)
check('owner cannot change profile roles via API', (await fails(owner, `update profiles set role = 'owner' where id = $1`, [userA], /permission denied/)) === true)
check('member cannot write payments directly', (await fails(userA, `update payments set status = 'paid' where member_id = $1`, [memberA.id], /permission denied/)) === true)
check('member cannot edit own member record', (await as(userA, (c) => c.q(`update members set first_name = 'x' where id = $1 returning id`, [memberA.id]))).length === 0)
check('member cannot call private helpers', (await fails(userA, `select private.next_receipt_number($1)`, [gymId], /permission denied/)) === true)
check('owner cannot advance receipt counter', (await fails(owner, `update gyms set next_receipt_number = 1`, [], /permission denied/)) === true)
check('member cannot check themselves in', (await fails(userA, `select check_in_member($1)`, [memberA.id], /staff/)) === true)

// --- cross-gym ------------------------------------------------------------------------------
const gym2 = (await one(`insert into gyms (name, currency) values ('Other gym', 'INR') returning id`)).id
const m2 = (await one(`insert into members (gym_id, member_code, first_name) values ($1, 'X-1', 'Other') returning id`, [gym2])).id
const plan1 = (await one('select id, price_minor from membership_plans where is_active limit 1'))
let crossFk
try { await db.query(`insert into memberships (gym_id, member_id, plan_id, start_date, end_date, price_minor, currency, kind) values ($1,$2,$3,'2027-01-01','2027-01-31',100,'INR','new')`, [gymId, m2, plan1.id]); crossFk = 'no error' } catch (e) { crossFk = /foreign key/.test(e.message) }
check('database rejects a membership linking two gyms', crossFk === true, crossFk)
check('owner cannot see another gym\'s members', (await as(owner, (c) => c.q('select id from members where gym_id = $1', [gym2]))).length === 0)
check('owner cannot add a member to another gym', (await fails(owner, `insert into members (gym_id, member_code, first_name) values ($1, 'Y', 'Y')`, [gym2], /row-level security/)) === true)
const owner2 = await account('owner2@example.test', 'owner', { gym: gym2 })
check('other gym owner sees none of gym 1 payments', (await count(owner2, 'payments')) === 0)

// --- payment + renewal workflow -------------------------------------------------------------
const flow = await (async () => {
  let receipt, status
  await db.transaction(async (tx) => {
    const run = async (uid, sql, params) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' })])
      await tx.query('set local role authenticated')
      return (await tx.query(sql, params)).rows[0]
    }
    const ms = await run(userB, 'select * from request_renewal($1)', [plan1.id])
    const pay = await run(userB, `select * from submit_manual_payment($1, 'upi', 'UPI-TEST-123456')`, [ms.id])
    await tx.query('savepoint s1')
    try { await run(userB, `select * from submit_manual_payment($1, 'upi', 'UPI-TEST-999999')`, [ms.id]); status = 'duplicate allowed' } catch (e) { status = /already being verified/.test(e.message) ? 'ok' : e.message; await tx.query('rollback to savepoint s1') }
    await tx.query('savepoint s2')
    try { await run(owner, 'select * from approve_payment($1, false)', [pay.id]); status += ' / unverified approve allowed' } catch { await tx.query('rollback to savepoint s2') }
    const paid = await run(owner, `select * from approve_payment($1, true, 'Seen in bank statement')`, [pay.id])
    receipt = paid.receipt_number
    const seen = await run(userB, 'select status from payments where id = $1', [pay.id])
    status += ` / member sees ${seen.status}`
    await tx.query('savepoint s3')
    try { await run(userB, 'select cancel_renewal($1)', [ms.id]); status += ' / cancelled paid term' } catch { await tx.query('rollback to savepoint s3') }
    throw new Error('__rollback__')
  }).catch((e) => { if (e.message !== '__rollback__') status = 'error: ' + e.message })
  return { receipt, status }
})()
check('renewal -> proof -> owner approval -> member sees paid', flow.status === 'ok / member sees paid' && /^EG-R-\d{5}$/.test(flow.receipt ?? ''), JSON.stringify(flow))
check('reject needs a reason', (await fails(owner, `select reject_payment(id, ' ') from payments where status = 'under_review' limit 1`, [], /reason/)) === true)
check('member cannot approve payments', (await fails(userA, `select approve_payment(id, true) from payments where member_id = $1 limit 1`, [memberA.id], /owner/)) === true)

// --- attendance -------------------------------------------------------------------------------
const checkin = await as(owner, async (c) => {
  await c.q(`update attendance set check_out_at = greatest(now(), check_in_at + interval '1 minute') where member_id = $1 and check_out_at is null`, [memberA.id])
  const first = await c.one('select * from check_in_member($1)', [memberA.id])
  try { await c.q('savepoint a'); await c.q('select check_in_member($1)', [memberA.id]); return 'double check-in allowed' } catch (e) { await c.q('rollback to savepoint a'); return first?.id && /already checked in/.test(e.message) ? 'ok' : e.message }
})
check('owner checks a member in once, not twice', checkin === 'ok', checkin)

// --- nutrition --------------------------------------------------------------------------------
const logged = await as(userA, async (c) => {
  const pm = await c.one('select id from planned_meals where plan_date <= current_date order by plan_date limit 1')
  if (!pm) return 'no past planned meal'
  const first = await c.one('select * from log_planned_meals($1)', [[pm.id]])
  const second = await c.one('select * from log_planned_meals($1)', [[pm.id]])
  return `${first.added}/${first.skipped} then ${second.added}/${second.skipped}`
})
check('planned meal logs once; second attempt is skipped', /^[1-9]\d*\/0 then 0\/[1-9]/.test(logged), logged)
check('diary refuses future dates', (await fails(userA, `insert into nutrition_log_entries (entry_date, meal, food_id, servings) select current_date + 5, 'lunch', id, 1 from foods limit 1`, [], /row-level security/)) === true)
check('member diary insert fills gym/member automatically', (await as(userA, (c) => c.q(`insert into nutrition_log_entries (entry_date, meal, food_id, servings) select current_date - 1, 'lunch', id, 1 from foods limit 1 returning member_id`)))[0]?.member_id === memberA.id)
check('member cannot log into another member', (await fails(userA, `insert into nutrition_log_entries (member_id, gym_id, entry_date, meal, food_id, servings) select $1, $2, current_date - 1, 'lunch', id, 1 from foods limit 1`, [memberB.id, gymId], /row-level security/)) === true)
check('targets must keep macros within 15%', (await fails(userB, `insert into nutrition_targets (calories, protein_grams, carbs_grams, fat_grams) values (2000, 10, 10, 10)`, [], /nutrition_targets_macros_match/)) === true)
const applied = await as(userB, async (c) => {
  const t = await c.one('select id from nutrition_templates limit 1')
  const n = (await c.one(`select apply_nutrition_template($1, array[current_date + 1, current_date + 2]::date[]) n`, [t.id])).n
  const again = (await c.one(`select apply_nutrition_template($1, array[current_date + 1]::date[]) n`, [t.id])).n
  return `${n}/${again}`
})
check('nutrition template fills empty slots only', applied === '8/0', applied)

// --- workouts ---------------------------------------------------------------------------------
const workout = await as(userB, async (c) => {
  const ex = await c.one('select id from exercises limit 1')
  const s = await c.one(`insert into workout_sessions (name) values ('Test') returning id`)
  const e = await c.one('insert into session_exercises (session_id, position, exercise_id) values ($1, 0, $2) returning id', [s.id, ex.id])
  await c.q('insert into session_sets (session_exercise_id, set_index, reps, weight_kg, completed) values ($1, 0, 10, 20, false), ($1, 1, 8, 20, false)', [e.id])
  let r = ''
  try { await c.q('savepoint w'); await c.q('select finish_workout_session($1)', [s.id]); r = 'finished with no sets' } catch { await c.q('rollback to savepoint w') }
  try { await c.q('savepoint w2'); await c.q(`insert into workout_sessions (name) values ('Second')`); r += ' two active' } catch { await c.q('rollback to savepoint w2') }
  await c.q('update session_sets set completed = true where set_index = 0 and session_exercise_id = $1', [e.id])
  const done = await c.one('select * from finish_workout_session($1)', [s.id])
  const left = (await c.one('select count(*)::int n from session_sets where session_exercise_id = $1', [e.id])).n
  return r || (done.completed_at && left === 1 ? 'ok' : `left ${left}`)
})
check('finishing a workout needs a set, drops unticked sets, one active at a time', workout === 'ok', workout)
check('member cannot edit trainer routine exercises', (await fails(userA, `update workout_routines set exercises = '[]' where source = 'trainer'`, [], /trainer/)) === true)
check('member can reschedule trainer routine', (await as(userA, (c) => c.q(`update workout_routines set scheduled_days = '{2}' where source = 'trainer' returning id`))).length > 0)

// --- trainer consent --------------------------------------------------------------------------
check('trainer reads opted-in member measurements', (await count(trainer, 'body_measurements')) > 0)
await db.query('update members set share_fitness_with_trainer = false where id = $1', [memberA.id])
check('trainer loses access when the member opts out', (await count(trainer, 'body_measurements')) === 0)
check('trainer never sees progress photos', (await count(trainer, 'progress_photos')) === 0)
check('trainer cannot read payments', (await count(trainer, 'payments')) === 0)

// --- storage ----------------------------------------------------------------------------------
check('member uploads to own photo folder', (await as(userA, (c) => c.q(`insert into storage.objects (bucket_id, name) values ('progress-photos', $1) returning id`, [`${memberA.id}/front.jpg`]))).length === 1)
check('member cannot upload to another member folder', (await fails(userA, `insert into storage.objects (bucket_id, name) values ('progress-photos', $1)`, [`${memberB.id}/x.jpg`], /row-level security/)) === true)
await db.query(`insert into storage.objects (bucket_id, name) values ('progress-photos', $1), ('payment-proofs', $2)`, [`${memberA.id}/p.jpg`, `${gymId}/${memberA.id}/proof.png`])
check('owner cannot read progress photos', (await as(owner, (c) => c.q(`select id from storage.objects where bucket_id = 'progress-photos'`))).length === 0)
check('owner reads payment proofs of own gym', (await as(owner, (c) => c.q(`select id from storage.objects where bucket_id = 'payment-proofs'`))).length === 1)
check('other member cannot read payment proof', (await as(userB, (c) => c.q(`select id from storage.objects where bucket_id = 'payment-proofs'`))).length === 0)

// --- archived member and announcements ------------------------------------------------------
check('member reads published announcements only', (await as(userA, (c) => c.q(`select status from announcements`))).every((r) => r.status === 'published'))
await db.query('update members set archived_at = now() where id = $1', [memberB.id])
check('archived member loses access', (await count(userB, 'members')) === 0 && (await count(userB, 'payments')) === 0)


// --- consent guard and link script --------------------------------------------------------
check('owner cannot switch on trainer sharing', (await fails(owner, 'update members set share_fitness_with_trainer = true where id = $1', [memberA.id], /Only the member/)) === true)
check('member switches sharing on through the RPC', (await as(userA, async (c) => { await c.q('select set_fitness_sharing(true)'); return (await c.one('select share_fitness_with_trainer s from members where id = $1', [memberA.id])).s })) === true)
await db.query('update members set share_fitness_with_trainer = true where id = $1', [memberA.id])
const otherTrainer = (await one('select id from trainers where id <> $1 limit 1', [memberA.trainer_id])).id
check('changing trainer switches sharing off', (await as(owner, async (c) => (await c.one('update members set trainer_id = $2 where id = $1 returning share_fitness_with_trainer s', [memberA.id, otherTrainer])).s)) === false)
const { readFileSync } = await import('node:fs')
await db.query(`insert into auth.users (id, email) values ($1, 'owner@example.test')`.replace('owner@', 'OWNER@'), [randomUUID()]).catch(() => {})
for (const n of [1, 2, 3, 4]) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [randomUUID(), `member${n}@example.test`])
await db.exec(readFileSync(process.argv[2] + '/supabase/dev/link-test-accounts.sql', 'utf8'))
const linked = await one(`select count(*)::int n from profiles p join auth.users u on u.id = p.id where u.email like 'member_@example.test' and p.role = 'member'`)
check('dev link script links test accounts and skips already-linked members', linked.n >= 2 && linked.n <= 4, linked.n)

// --- invitations and owner setup ------------------------------------------------------------
const invitee = (await one(`select id, email from members where email <> '' and archived_at is null and id not in (select member_id from profiles where member_id is not null) limit 1`))
const newUser = randomUUID()
await db.query('insert into auth.users (id, email) values ($1, $2)', [newUser, invitee.email.toUpperCase()])
check('uninvited email cannot claim a member', (await fails(newUser, 'select claim_member_account()', [], /No gym invitation/)) === true)
check('member cannot mark themselves invited', (await fails(newUser, 'update members set app_invited_at = now()', [], /./)) !== 'no error' || (await count(newUser, 'members')) === 0)
await as(owner, (c) => c.q('update members set app_invited_at = now() where id = $1', [invitee.id])).then(() => db.query('update members set app_invited_at = now() where id = $1', [invitee.id]))
const claimed = await as(newUser, async (c) => { const p = await c.one('select * from claim_member_account()'); const again = await c.one('select * from claim_member_account()'); const sees = (await c.one('select count(*)::int n from members')).n; return p.member_id === invitee.id && p.role === 'member' && again.id === p.id && sees === 1 })
check('invited member claims own record once, by confirmed email', claimed === true)
const unconfirmed = randomUUID()
const inv2 = (await one(`select id, email from members where email <> '' and archived_at is null and id <> $1 and id not in (select member_id from profiles where member_id is not null) limit 1`, [invitee.id]))
await db.query('update members set app_invited_at = now() where id = $1', [inv2.id])
await db.query('insert into auth.users (id, email, email_confirmed_at) values ($1, $2, null)', [unconfirmed, inv2.email])
check('unconfirmed email cannot claim', (await fails(unconfirmed, 'select claim_member_account()', [], /Confirm your email/)) === true)
check('members cannot run owner setup', (await fails(userA, `select private.create_gym_with_owner('x@example.test', 'X')`, [], /permission denied/)) === true)
const ownerUser = randomUUID()
await db.query(`insert into auth.users (id, email) values ($1, 'newowner@example.test')`, [ownerUser])
const newGym = (await one(`select private.create_gym_with_owner('newowner@example.test', 'New Gym') id`)).id
check('administrator setup creates gym, settings and owner profile', (await one('select count(*)::int n from profiles p join gym_settings s on s.gym_id = p.gym_id where p.id = $1 and p.role = $2 and p.gym_id = $3', [ownerUser, 'owner', newGym])).n === 1)
check('owner records only simulated deliveries', (await fails(owner, `insert into notification_deliveries (gym_id, source_kind, channel, status) values ($1, 'announcement', 'whatsapp', 'sent')`, [gymId], /row-level security/)) === true
  && (await as(owner, (c) => c.q(`insert into notification_deliveries (gym_id, source_kind, channel, status) values ($1, 'announcement', 'whatsapp', 'not_connected') returning id`, [gymId]))).length === 1)

// --- atomic session save -------------------------------------------------------------------
const sessionA = (await one(`select s.id from workout_sessions s where s.member_id = $1 limit 1`, [memberA.id]))
const exerciseId = (await one('select id from exercises limit 1')).id
if (sessionA) {
  const payload = JSON.stringify([{ exerciseId, restSeconds: 60, sets: [{ reps: 5, weightKg: 50, durationMinutes: null, completed: true }, { reps: 5, weightKg: 52.5, completed: false }] }])
  const saved = await as(userA, async (c) => { await c.q('select replace_session_exercises($1, $2::jsonb)', [sessionA.id, payload]); return (await c.one(`select count(*)::int n from session_sets s join session_exercises e on e.id = s.session_exercise_id where e.session_id = $1`, [sessionA.id])).n })
  check('member replaces own session exercises atomically', saved === 2, saved)
  check('member cannot replace another member\'s session', (await fails(userB, 'select replace_session_exercises($1, $2::jsonb)', [sessionA.id, payload], /Workout not found/)) === true)
  const bad = JSON.stringify([{ exerciseId: randomUUID(), sets: [] }])
  const kept = await as(userA, async (c) => { const before = (await c.one('select count(*)::int n from session_exercises where session_id = $1', [sessionA.id])).n; try { await c.q('savepoint s'); await c.q('select replace_session_exercises($1, $2::jsonb)', [sessionA.id, bad]) } catch { await c.q('rollback to savepoint s') } return before === (await c.one('select count(*)::int n from session_exercises where session_id = $1', [sessionA.id])).n })
  check('failed session save leaves the old exercises in place', kept === true)
}

const goalSet = await as(userA, async (c) => { await c.q(`select update_my_goal('build_muscle')`); return (await c.one('select goal from members where id = $1', [memberA.id])).goal })
check('member updates own goal through function', goalSet === 'build_muscle')
check('owner cannot use member goal function', (await fails(owner, `select update_my_goal('build_muscle')`, [], /Only members/)) === true)

const methodOn = async (gym, method) => (await one('select private.payment_method_enabled($1, $2::payment_method) enabled', [gym, method])).enabled
check('new gym with empty settings accepts the default methods', (await methodOn(newGym, 'upi')) === true && (await methodOn(newGym, 'bank_transfer')) === true && (await methodOn(newGym, 'cash')) === true && (await methodOn(newGym, 'wallet')) === false)
await db.query(`update gym_settings set settings = jsonb_set(settings, '{payments}', '{"enabledMethods":{"upi":false}}') where gym_id = $1`, [newGym])
check('a method the owner switched off stays off', (await methodOn(newGym, 'upi')) === false)

// --- Day 4: owner notes, secure QR check-in, automations ------------------------------------
// Like as(), but keeps the changes (multi-step flows across users).
async function asKeep(uid, fn) {
  let out
  await db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' })])
    await tx.query('set local role authenticated')
    out = await fn({ q: async (s, p) => (await tx.query(s, p)).rows, one: async (s, p) => (await tx.query(s, p)).rows[0] })
  })
  return out
}
const keepFails = async (uid, sql, params, pattern) => {
  try { await asKeep(uid, (c) => c.q(sql, params)); return 'no error' } catch (e) { return pattern.test(e.message) ? true : e.message }
}

// Owner notes
check('members table has no owner notes column any more', (await one(`select count(*)::int n from information_schema.columns where table_name = 'members' and column_name = 'notes'`)).n === 0)
check('owner reads member notes', (await count(owner, 'member_notes')) > 0)
check('member cannot read owner notes', (await count(userA, 'member_notes')) === 0)
check('trainer cannot read owner notes', (await count(trainer, 'member_notes')) === 0)
check('member cannot write owner notes', (await fails(userA, `insert into member_notes (member_id, gym_id, notes) values ($1, $2, 'x')`, [memberA.id, gymId], /row-level security|permission/)) === true)

// Secure QR check-in: a member with an active plan and no open visit.
const qrMember = (await one(`select m.id from members m join memberships t on t.member_id = m.id
  where m.archived_at is null and current_date between t.start_date and t.end_date and not exists (select 1 from profiles p where p.member_id = m.id) limit 1`)).id
await db.query(`update attendance set check_out_at = greatest(now(), check_in_at + interval '1 minute') where member_id = $1 and check_out_at is null`, [qrMember])
const qrUser = await account('qr@example.test', 'member', { member: qrMember })
const issue = () => asKeep(qrUser, (c) => c.one('select token from issue_check_in_token()')).then((r) => r.token)
const scan = (uid, token) => asKeep(uid, (c) => c.one('select member_id, method from check_in_with_token($1)', [token]))

const token1 = await issue()
check('member gets a random one-time code', /^EGQR1\.[0-9a-f]{64}$/.test(token1), token1)
check('only a hash of the code is stored', (await one('select count(*)::int n from private.check_in_tokens where token_hash = sha256(convert_to($1, \'UTF8\'))', [token1])).n === 1
  && (await one(`select count(*)::int n from private.check_in_tokens where encode(token_hash, 'escape') like '%EGQR1%'`)).n === 0)
check('signed-in users cannot read the code table', (await fails(userA, 'select * from private.check_in_tokens', [], /permission denied/)) === true)
check('member cannot check themselves in with a code', (await keepFails(qrUser, 'select check_in_with_token($1)', [token1], /Only gym staff/)) === true)
check('another gym cannot use the code', (await keepFails(owner2, 'select check_in_with_token($1)', [token1], /not valid/)) === true)
const visit = await scan(owner, token1)
check('front desk checks the member in with the code', visit?.member_id === qrMember && visit.method === 'qr', JSON.stringify(visit))
await db.query(`update attendance set check_out_at = greatest(now(), check_in_at + interval '1 minute') where member_id = $1 and check_out_at is null`, [qrMember])
check('a used code cannot be replayed', (await keepFails(owner, 'select check_in_with_token($1)', [token1], /already used/)) === true)
const token2 = await issue()
await db.query(`update private.check_in_tokens set expires_at = now() - interval '1 second'`)
check('an expired code is refused', (await keepFails(owner, 'select check_in_with_token($1)', [token2], /expired/)) === true)
const token3 = await issue()
const token4 = await issue()
check('a new code cancels the previous one', (await keepFails(owner, 'select check_in_with_token($1)', [token3], /not valid/)) === true)
check('a made-up code is refused', (await keepFails(owner, 'select check_in_with_token($1)', ['EGQR1.' + 'ab'.repeat(32)], /not valid/)) === true)
check('garbage is refused before any lookup', (await keepFails(owner, 'select check_in_with_token($1)', ['https://example.com'], /not an Emerald Gym check-in code/)) === true)
await scan(owner, token4)
const token5 = await issue()
check('QR check-in still refuses a duplicate visit', (await keepFails(owner, 'select check_in_with_token($1)', [token5], /already checked in/)) === true)
check('the failed duplicate did not burn the code', (await one('select used_at from private.check_in_tokens where token_hash = sha256(convert_to($1, \'UTF8\'))', [token5])).used_at === null)
await db.query(`update attendance set check_out_at = greatest(now(), check_in_at + interval '1 minute') where member_id = $1 and check_out_at is null`, [qrMember])
await db.query(`update gym_settings set settings = jsonb_set(settings, '{checkIn,qrEnabled}', 'false') where gym_id = $1`, [gymId])
check('codes are refused when QR check-in is off', (await keepFails(qrUser, 'select issue_check_in_token()', [], /turned off/)) === true
  && (await keepFails(owner, 'select check_in_with_token($1)', [token5], /turned off/)) === true)
await db.query(`update gym_settings set settings = jsonb_set(settings, '{checkIn,qrEnabled}', 'true') where gym_id = $1`, [gymId])

// Automations: defaults, de-duplication, preferences, authorization.
check('every gym has the five default rules', (await one('select count(*)::int n from automation_rules where gym_id = $1', [newGym])).n === 5)
await db.query(`update automation_rules set is_enabled = true, offset_days = 40 where gym_id = $1 and kind in ('membership_expiry', 'overdue_payment', 'inactive_member', 'welcome')`, [gymId])
await db.query(`update automation_rules set is_enabled = true, frequency = 'daily' where gym_id = $1 and kind = 'periodic_report'`, [gymId])
const notified = async () => (await one('select count(*)::int n from member_notifications')).n
const firstRun = (await one('select private.run_automations($1) n', [gymId])).n
const afterFirst = await notified()
const secondRun = (await one('select private.run_automations($1) n', [gymId])).n
check('the runner sends reminders', firstRun > 0 && afterFirst > 0, `${firstRun}/${afterFirst}`)
check('running again sends nothing twice', secondRun === 0 && (await notified()) === afterFirst, `${secondRun}`)
check('the owner summary is recorded once per day', (await one(`select count(*)::int n from notification_deliveries where dedupe_key like 'report:%'`)).n === 1)
const reminded = (await one(`select member_id from member_notifications where kind = 'membership_expiry' limit 1`))?.member_id
if (reminded) {
  await db.query('delete from member_notifications where member_id = $1', [reminded])
  await db.query(`insert into member_preferences (member_id, gym_id, membership_reminders) values ($1, $2, false)`, [reminded, gymId])
  await db.query('select private.run_automations($1)', [gymId])
  check('a member who opted out gets no membership reminders', (await one(`select count(*)::int n from member_notifications where member_id = $1 and kind in ('membership_expiry', 'overdue_payment')`, [reminded])).n === 0)
} else check('a member who opted out gets no membership reminders', false, 'no expiring membership in the seed')
const someone = (await one('select member_id from member_notifications n where not exists (select 1 from profiles p where p.member_id = n.member_id) limit 1')).member_id
const someoneUser = await account('notified@example.test', 'member', { member: someone })
check('members read only their own notifications', (await as(someoneUser, (c) => c.q('select distinct member_id from member_notifications'))).every((r) => r.member_id === someone)
  && (await count(someoneUser, 'member_notifications')) > 0)
check('member cannot write notifications', (await fails(someoneUser, `insert into member_notifications (gym_id, member_id, kind, title, body, dedupe_key) values ($1, $2, 'welcome', 'x', 'x', 'x')`, [gymId, someone], /permission denied|row-level/)) === true)
check('member cannot run automations', (await fails(userA, 'select run_automations_now()', [], /Only the gym owner/)) === true)
check('members cannot call the runner directly', (await fails(userA, 'select private.run_automations()', [], /permission denied/)) === true)
check('owner runs a single rule now', Number((await as(owner, (c) => c.one(`select run_automations_now((select id from automation_rules where gym_id = $1 and kind = 'welcome')) n`, [gymId]))).n) >= 0)
const offRule = await as(owner, async (c) => {
  await c.q(`update automation_rules set is_enabled = false where gym_id = $1 and kind = 'welcome'`, [gymId])
  try { await c.q(`select run_automations_now((select id from automation_rules where gym_id = $1 and kind = 'welcome'))`, [gymId]); return 'no error' } catch (e) { return /Turn the rule on/.test(e.message) || e.message }
})
check('owner cannot run a rule that is off', offRule === true, offRule)
const foreignRule = (await one(`select id from automation_rules where gym_id = $1 and kind = 'membership_expiry'`, [gymId])).id
check('owner cannot run another gym\'s rule', (await fails(owner2, 'select run_automations_now($1)', [foreignRule], /Turn the rule on/)) === true)
check('member manages own notification preferences', (await as(userA, async (c) => { await c.q('insert into member_preferences (announcements) values (false)'); return (await c.one('select announcements from member_preferences')).announcements })) === false)
check('member cannot set another member\'s preferences', (await fails(userA, 'insert into member_preferences (member_id, gym_id) values ($1, $2)', [memberB.id, gymId], /row-level security/)) === true)

console.log(results.join('\n'))
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
