// Development-only seed generator.
//
// Reads the fictional demo data in src/mocks (the same data the prototype shows) and writes
// supabase/seed.sql plus supabase/dev/link-test-accounts.sql. Mock ids such as 'm01' become
// stable UUIDs, so the seed and the link script always agree.
//
//   npm run db:seed:generate
//
// The output contains only invented people and businesses. Never point this at real data.

import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// --- Load the mocks through Vite so TypeScript and the @/ alias work -------------------
const vite = await createServer({ root, configFile: join(root, 'vite.config.ts'), server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
let gym, fitness, anchor, business
try {
  gym = await vite.ssrLoadModule('/src/mocks/gym.ts')
  fitness = await vite.ssrLoadModule('/src/mocks/fitness.ts')
  anchor = await vite.ssrLoadModule('/src/mocks/anchor.ts')
  business = await vite.ssrLoadModule('/src/config/business.ts')
} finally {
  await vite.close()
}

// --- Stable UUIDs ------------------------------------------------------------------------
function uuid(kind, id) {
  const hex = createHash('sha1').update(`emerald-gym-seed:${kind}:${id}`).digest('hex')
  // RFC 4122 layout, version 5 (name-based), variant 10xx.
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}
const GYM = uuid('gym', 'demo')
const id = {
  member: (v) => uuid('member', v), trainer: (v) => uuid('trainer', v), plan: (v) => uuid('plan', v),
  membership: (v) => uuid('membership', v), payment: (v) => uuid('payment', v), attendance: (v) => uuid('attendance', v),
  expense: (v) => uuid('expense', v), announcement: (v) => uuid('announcement', v), automation: (v) => uuid('automation', v),
  delivery: (v) => uuid('delivery', v), exercise: (v) => uuid('exercise', v), food: (v) => uuid('food', v),
  workoutTemplate: (v) => uuid('workout-template', v), nutritionTemplate: (v) => uuid('nutrition-template', v),
  assignment: (v) => uuid('assignment', v), routine: (v) => uuid('routine', v), session: (v) => uuid('session', v),
  sessionExercise: (v) => uuid('session-exercise', v), set: (v) => uuid('set', v), savedMeal: (v) => uuid('saved-meal', v),
  plannedMeal: (v) => uuid('planned-meal', v), plannedItem: (v) => uuid('planned-item', v), log: (v) => uuid('nutrition-log', v),
  water: (v) => uuid('water', v), measurement: (v) => uuid('measurement', v),
}
const nullable = (fn) => (v) => (v == null ? null : fn(v))
const remapPortions = (items = []) => items.map((item) => ({ ...item, foodId: id.food(item.foodId) }))

// --- Rows (snake_case, matching the migrations) -------------------------------------------
const settings = structuredClone(business.defaultBusinessSettings)
const featureFlags = settings.features
delete settings.features
settings.branding.logoDataUrl = null
const receiptNumbers = gym.payments.map((p) => Number(p.receiptNumber?.replace(/\D/g, '') ?? 0))

const tables = []
const table = (name, rows) => tables.push({ name, rows })

table('gyms', [{
  id: GYM, name: settings.profile.displayName, legal_name: settings.profile.legalName,
  locale: settings.regional.locale, currency: settings.regional.currency, time_zone: settings.regional.timeZone,
  week_starts_on: settings.regional.weekStartsOn, receipt_prefix: 'EG-R-', next_receipt_number: Math.max(0, ...receiptNumbers) + 1,
}])
table('gym_settings', [{ gym_id: GYM, settings, feature_flags: featureFlags }])

table('trainers', gym.trainers.map((t) => ({
  id: id.trainer(t.id), gym_id: GYM, first_name: t.firstName, last_name: t.lastName, specialties: t.specialties, bio: t.bio,
  phone: t.phone, email: t.email, joined_on: t.joinedOn, schedule: t.schedule,
})))
table('trainer_compensation', gym.trainers.map((t) => ({
  trainer_id: id.trainer(t.id), gym_id: GYM, monthly_salary_minor: t.monthlySalary.amountMinor, currency: t.monthlySalary.currency,
})))
table('members', gym.members.map((m) => ({
  id: id.member(m.id), gym_id: GYM, member_code: m.memberCode, first_name: m.firstName, last_name: m.lastName, email: m.email,
  phone: m.phone, gender: m.gender, date_of_birth: m.dateOfBirth, joined_on: m.joinedOn, goal: m.goal,
  trainer_id: nullable(id.trainer)(m.trainerId), emergency_contact_name: m.emergencyContact.name,
  emergency_contact_phone: m.emergencyContact.phone, archived_at: m.archivedAt,
  // Demo members share with their trainer so trainer access can be tested.
  share_fitness_with_trainer: anchor.DEMO_MEMBER_IDS.includes(m.id),
})))
table('member_notes', gym.members.filter((m) => m.notes).map((m) => ({ member_id: id.member(m.id), gym_id: GYM, notes: m.notes })))
table('membership_plans', gym.membershipPlans.map((p) => ({
  id: id.plan(p.id), gym_id: GYM, name: p.name, duration_months: p.durationMonths, price_minor: p.price.amountMinor,
  currency: p.price.currency, discount_percent: p.discountPercent, description: p.description, benefits: p.benefits,
  is_active: p.isActive, created_at: p.createdAt,
})))
table('memberships', gym.memberships.map((m) => ({
  id: id.membership(m.id), gym_id: GYM, member_id: id.member(m.memberId), plan_id: id.plan(m.planId), start_date: m.startDate,
  end_date: m.endDate, price_minor: m.price.amountMinor, currency: m.price.currency, kind: m.kind, created_at: m.createdAt,
})))
table('payments', gym.payments.map((p) => ({
  id: id.payment(p.id), gym_id: GYM, member_id: id.member(p.memberId), membership_id: id.membership(p.membershipId),
  amount_minor: p.amount.amountMinor, currency: p.amount.currency, method: p.method, channel: p.channel, status: p.status,
  paid_at: p.paidAt, receipt_number: p.receiptNumber, transaction_reference: p.transactionReference, recorded_by: p.recordedBy,
  is_simulation: p.isSimulation, notes: p.notes, created_at: p.createdAt,
})))
table('payment_proofs', gym.payments.filter((p) => p.proof).map((p) => ({
  payment_id: id.payment(p.id), gym_id: GYM, member_id: id.member(p.memberId), storage_path: null, file_name: p.proof.fileName,
  claimed_reference: p.proof.claimedReference, uploaded_at: p.proof.uploadedAt, is_mock: true,
})))
table('payment_reviews', gym.payments.filter((p) => p.review).map((p) => ({
  payment_id: id.payment(p.id), gym_id: GYM, member_id: id.member(p.memberId), decision: p.review.decision,
  reviewed_at: p.review.reviewedAt, settlement_verified: p.review.settlementVerified, reason: p.review.reason,
})))
table('attendance', gym.attendance.map((a) => ({
  id: id.attendance(a.id), gym_id: GYM, member_id: id.member(a.memberId), check_in_at: a.checkInAt, check_out_at: a.checkOutAt, method: a.method,
})))
table('expenses', gym.expenses.map((e) => ({
  id: id.expense(e.id), gym_id: GYM, category: e.category, description: e.description, amount_minor: e.amount.amountMinor,
  currency: e.amount.currency, spent_on: e.spentOn, method: e.method,
})))
table('announcements', gym.announcements.map((a) => ({
  id: id.announcement(a.id), gym_id: GYM, title: a.title, body: a.body, audience: a.audience, channels: a.channels, status: a.status,
  is_pinned: a.isPinned, published_at: a.publishedAt, created_at: a.createdAt,
})))
table('automation_rules', gym.automationRules.map((r) => ({
  id: id.automation(r.id), gym_id: GYM, kind: r.kind, name: r.name, is_enabled: r.isEnabled, offset_days: r.offsetDays,
  frequency: r.frequency, channels: r.channels, message_template: r.messageTemplate, last_run_at: r.lastRunAt,
})))
table('notification_deliveries', gym.deliveries.map((d) => ({
  id: id.delivery(d.id), gym_id: GYM, source_kind: d.source.kind,
  announcement_id: d.source.kind === 'announcement' ? id.announcement(d.source.id) : null,
  automation_rule_id: d.source.kind === 'automation' ? id.automation(d.source.id) : null,
  label: d.source.label, recipient_count: d.recipientCount, channel: d.channel, status: d.status, message: d.message, created_at: d.createdAt,
})))

// Fitness libraries: the exercise and food libraries are shared (gym_id null).
table('exercises', fitness.exercises.map((e) => ({
  id: id.exercise(e.id), gym_id: null, name: e.name, primary_muscle: e.primaryMuscle, secondary_muscles: e.secondaryMuscles,
  equipment: e.equipment, difficulty: e.difficulty, tracking: e.tracking, instructions: e.instructions, steps: e.steps,
})))
table('foods', fitness.foods.map((f) => ({
  id: id.food(f.id), gym_id: null, created_by_member_id: null, source: 'starter', name: f.name, cuisine: f.cuisine, category: f.category,
  serving_size: f.servingSize, serving_grams: f.servingGrams, calories: f.calories, protein_grams: f.proteinGrams,
  carbs_grams: f.carbsGrams, fat_grams: f.fatGrams, diet: f.diet, data_source: 'Illustrative demo values (approximate, not lab-verified)',
})))
table('workout_templates', fitness.workoutTemplates.map((t) => ({
  id: id.workoutTemplate(t.id), gym_id: GYM, name: t.name, description: t.description, level: t.level, is_demo: true, created_at: t.createdAt,
  days: t.days.map((day) => ({ ...day, exercises: day.exercises.map((e) => ({ ...e, exerciseId: id.exercise(e.exerciseId) })) })),
})))
table('nutrition_templates', fitness.nutritionTemplates.map((t) => ({
  id: id.nutritionTemplate(t.id), gym_id: GYM, name: t.name, description: t.description, calories: t.calories,
  protein_grams: t.proteinGrams, carbs_grams: t.carbsGrams, fat_grams: t.fatGrams, is_demo: true, created_at: t.createdAt,
  meals: t.meals.map((meal) => (meal.items ? { ...meal, items: remapPortions(meal.items) } : meal)),
})))
table('template_assignments', fitness.templateAssignments.map((a) => ({
  id: id.assignment(a.id), gym_id: GYM, member_id: id.member(a.memberId), kind: a.kind,
  workout_template_id: a.kind === 'workout' ? id.workoutTemplate(a.templateId) : null,
  nutrition_template_id: a.kind === 'nutrition' ? id.nutritionTemplate(a.templateId) : null,
  trainer_id: nullable(id.trainer)(a.trainerId), assigned_at: a.assignedAt,
})))
table('saved_meals', fitness.savedMeals.map((s) => ({
  id: id.savedMeal(s.id), gym_id: GYM, member_id: nullable(id.member)(s.memberId), name: s.name, meal: s.meal,
  items: remapPortions(s.items), created_at: s.createdAt,
})))

// Personal fitness data for the fictional demo members only.
table('workout_routines', fitness.workoutRoutines.map((r) => ({
  id: id.routine(r.id), gym_id: GYM, member_id: id.member(r.memberId), name: r.name, description: r.description, source: r.source,
  trainer_id: nullable(id.trainer)(r.trainerId), program_id: nullable(id.workoutTemplate)(r.programId), scheduled_days: r.scheduledDays,
  exercises: r.exercises.map((e) => ({ ...e, exerciseId: id.exercise(e.exerciseId) })), created_at: r.createdAt,
})))
table('workout_sessions', fitness.workoutSessions.map((s) => ({
  id: id.session(s.id), gym_id: GYM, member_id: id.member(s.memberId), routine_id: nullable(id.routine)(s.routineId), name: s.name,
  started_at: s.startedAt, completed_at: s.completedAt, notes: s.notes, paused_ms: s.pausedMs ?? 0, paused_at: s.pausedAt ?? null,
})))
table('session_exercises', fitness.workoutSessions.flatMap((s) => s.exercises.map((e, position) => ({
  id: id.sessionExercise(`${s.id}:${position}`), member_id: id.member(s.memberId), session_id: id.session(s.id), position,
  exercise_id: id.exercise(e.exerciseId), rest_seconds: e.restSeconds,
}))))
table('session_sets', fitness.workoutSessions.flatMap((s) => s.exercises.flatMap((e, position) => e.sets.map((set, setIndex) => ({
  id: id.set(`${s.id}:${set.id}`), member_id: id.member(s.memberId), session_exercise_id: id.sessionExercise(`${s.id}:${position}`),
  set_index: setIndex, reps: set.reps, weight_kg: set.weightKg, duration_minutes: set.durationMinutes, completed: set.completed,
})))))
table('planned_meals', fitness.plannedMeals.map((p) => ({
  id: id.plannedMeal(p.id), gym_id: GYM, member_id: id.member(p.memberId), plan_date: p.date, meal: p.meal, name: p.name, source: p.source,
})))
table('planned_meal_items', fitness.plannedMeals.flatMap((p) => p.items.map((item, position) => ({
  id: id.plannedItem(item.id), member_id: id.member(p.memberId), planned_meal_id: id.plannedMeal(p.id), position,
  food_id: id.food(item.foodId), servings: item.servings,
}))))
table('nutrition_log_entries', fitness.nutritionLog.map((e) => ({
  id: id.log(e.id), gym_id: GYM, member_id: id.member(e.memberId), entry_date: e.date, meal: e.meal, food_id: id.food(e.foodId),
  servings: e.servings, logged_at: e.loggedAt, planned_item_id: nullable(id.plannedItem)(e.plannedItemId),
})))
table('water_log_entries', fitness.waterLog.map((w) => ({
  id: id.water(w.id), gym_id: GYM, member_id: id.member(w.memberId), entry_date: w.date, millilitres: w.millilitres,
})))
table('nutrition_targets', fitness.nutritionTargets.map((t) => ({
  member_id: id.member(t.memberId), gym_id: GYM, calories: t.calories, protein_grams: t.proteinGrams, carbs_grams: t.carbsGrams,
  fat_grams: t.fatGrams, water_millilitres: t.waterMillilitres, source: t.source,
})))
table('fitness_profiles', fitness.fitnessProfiles.map((p) => ({
  member_id: id.member(p.memberId), gym_id: GYM, height_cm: p.heightCm, activity_level: p.activityLevel, diet: p.diet,
  goal_weight_kg: p.goalWeightKg, goal_body_fat_percent: p.goalBodyFatPercent, goal_waist_cm: p.goalWaistCm,
})))
table('body_measurements', fitness.bodyMeasurements.map((b) => ({
  id: id.measurement(b.id), gym_id: GYM, member_id: id.member(b.memberId), measured_on: b.measuredOn, weight_kg: b.weightKg,
  body_fat_percent: b.bodyFatPercent, waist_cm: b.waistCm, chest_cm: b.chestCm, hips_cm: b.hipsCm, arm_cm: b.armCm,
  thigh_cm: b.thighCm, shoulders_cm: b.shouldersCm,
})))

// --- SQL output -------------------------------------------------------------------------
function insert({ name, rows }) {
  if (!rows.length) return `-- ${name}: no rows\n`
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const json = JSON.stringify(rows.map((row) => Object.fromEntries(columns.map((c) => [c, row[c] ?? null]))))
  if (json.includes('$seed$')) throw new Error(`${name}: data contains the dollar-quote tag`)
  const list = columns.join(', ')
  // The shared libraries may already be there (supabase/starter-library.sql).
  const skip = name === 'exercises' || name === 'foods' ? '\non conflict (id) do nothing' : ''
  return `insert into public.${name} (${list})\nselect ${list} from jsonb_populate_recordset(null::public.${name}, $seed$${json}$seed$)${skip};\n`
}

const seed = `-- Emerald Gym DEVELOPMENT SEED. Generated by scripts/generate-seed.mjs from src/mocks. Do not edit.
--
-- Fictional people and a fictional gym only. For local development and a separate dev /
-- staging Supabase project. Never run it against a project that holds real customer data:
-- it refuses to run when the database already has a gym.
--
-- The Supabase CLI runs this file automatically after \`supabase db reset\` (local only).
-- Sign-in accounts are linked afterwards with supabase/dev/link-test-accounts.sql.

begin;

do $$
begin
  if exists (select 1 from public.gyms) then
    raise exception 'Seed refused: this database already contains a gym. The seed is for an empty development database only.';
  end if;
end;
$$;

${tables.map(insert).join('\n')}
-- The seed is setup, not activity: do not keep thousands of audit rows for it.
delete from public.audit_log;

commit;
`

const demo = (mockId) => gym.members.find((m) => m.id === mockId)
const memberLinks = anchor.DEMO_MEMBER_IDS.map((mockId, index) => {
  const m = demo(mockId)
  return `  ('member${index + 1}@example.test', 'member', '${id.member(mockId)}'::uuid, null::uuid, '${m.firstName} ${m.lastName}')`
})
const trainer = gym.trainers[0]
const link = `-- Emerald Gym DEVELOPMENT ONLY: link test sign-in accounts to the seeded demo gym.
-- Generated by scripts/generate-seed.mjs. Uses example.test addresses (a reserved test domain).
--
-- 1. In a DEVELOPMENT Supabase project, open Authentication > Users > Add user and create
--    these users with passwords you choose (never real people's addresses):
--      owner@example.test, trainer@example.test, member1@example.test ... member${memberLinks.length}@example.test
-- 2. Open SQL Editor and run this file. It only links accounts that exist; run it again after
--    adding more users. It never creates or changes passwords.

insert into public.profiles (id, gym_id, role, member_id, trainer_id, display_name)
select u.id, '${GYM}'::uuid, link.role::public.app_role, link.member_id, link.trainer_id, link.display_name
from (values
  ('owner@example.test', 'owner', null::uuid, null::uuid, 'Demo owner'),
  ('trainer@example.test', 'trainer', null::uuid, '${id.trainer(trainer.id)}'::uuid, '${trainer.firstName} ${trainer.lastName}'),
${memberLinks.join(',\n')}
) as link (email, role, member_id, trainer_id, display_name)
join auth.users u on lower(u.email) = link.email
-- Skips accounts (or demo members) that are already linked.
on conflict do nothing;

select p.display_name, p.role, u.email
from public.profiles p join auth.users u on u.id = p.id
where p.gym_id = '${GYM}'::uuid
order by p.role, u.email;
`

mkdirSync(join(root, 'supabase/dev'), { recursive: true })
const library = `-- Emerald Gym STARTER LIBRARY. Generated by scripts/generate-seed.mjs from src/mocks. Do not edit.
--
-- The shared exercise library and illustrative food list (gym_id null: every gym sees them).
-- Safe for any project, including production: it holds no people, and running it again
-- changes nothing. Food values are approximate demo values, labelled as such in the app
-- (data_source), not lab-verified. Replace or extend with a licensed dataset later.

begin;

${tables.filter((t) => t.name === 'exercises' || t.name === 'foods').map(insert).join('\n')}
commit;
`

writeFileSync(join(root, 'supabase/seed.sql'), seed)
writeFileSync(join(root, 'supabase/starter-library.sql'), library)
writeFileSync(join(root, 'supabase/dev/link-test-accounts.sql'), link)
console.log('Wrote supabase/starter-library.sql')
console.log(`Wrote supabase/seed.sql (${tables.reduce((n, t) => n + t.rows.length, 0)} rows in ${tables.length} tables) and supabase/dev/link-test-accounts.sql`)
