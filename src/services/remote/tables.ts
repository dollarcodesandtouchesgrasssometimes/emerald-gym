import { toLocalIso } from '@/lib/clock'
import type { Money } from '@/types/common'
import type { MockDatabase } from '../mock-db'

/**
 * The bridge between the app's data shape (`MockDatabase`, camelCase, nested) and the
 * database tables (snake_case, flat). Services keep working on `MockDatabase`; the sync
 * layer (`sync.ts`) turns changes into table rows with `toRows`, and loads tables back with
 * `fromRows`. Keep both directions in step with the migrations in supabase/migrations.
 */

export type Row = Record<string, unknown>

export interface TableSpec {
  name: string
  /** Primary key columns, used to match rows when diffing. */
  key: string[]
  /** Owner-managed tables need gym_id on insert (member tables get it from a column default). */
  gymOnInsert?: boolean
  /** Extra columns sent only on insert (not part of the diff). */
  insertExtras?: (row: Row) => Row
}

/**
 * Parents before children: inserts and updates run in this order, deletes in reverse.
 * `session_exercises` is special: a session's exercises and sets are saved together by
 * the replace_session_exercises database function (one transaction).
 */
export const TABLES: TableSpec[] = [
  { name: 'trainers', key: ['id'], gymOnInsert: true },
  { name: 'trainer_compensation', key: ['trainer_id'], gymOnInsert: true },
  { name: 'members', key: ['id'], gymOnInsert: true },
  // Owner-only notes (members and trainers cannot read them).
  { name: 'member_notes', key: ['member_id'], gymOnInsert: true },
  { name: 'member_preferences', key: ['member_id'] },
  { name: 'membership_plans', key: ['id'], gymOnInsert: true },
  { name: 'memberships', key: ['id'], gymOnInsert: true },
  { name: 'payments', key: ['id'] },
  { name: 'payment_proofs', key: ['payment_id'] },
  { name: 'payment_reviews', key: ['payment_id'] },
  { name: 'attendance', key: ['id'] },
  { name: 'expenses', key: ['id'], gymOnInsert: true },
  { name: 'announcements', key: ['id'], gymOnInsert: true },
  { name: 'automation_rules', key: ['id'], gymOnInsert: true },
  { name: 'notification_deliveries', key: ['id'], gymOnInsert: true },
  { name: 'exercises', key: ['id'] },
  { name: 'foods', key: ['id'], gymOnInsert: true, insertExtras: (row) => ({ source: row.created_by_member_id ? 'custom' : 'gym' }) },
  { name: 'workout_templates', key: ['id'], gymOnInsert: true, insertExtras: () => ({ is_demo: false }) },
  { name: 'nutrition_templates', key: ['id'], gymOnInsert: true, insertExtras: () => ({ is_demo: false }) },
  { name: 'template_assignments', key: ['id'], gymOnInsert: true },
  { name: 'saved_meals', key: ['id'], gymOnInsert: true },
  { name: 'workout_routines', key: ['id'] },
  { name: 'workout_sessions', key: ['id'] },
  { name: 'session_exercises', key: ['session_id'] },
  { name: 'planned_meals', key: ['id'] },
  { name: 'planned_meal_items', key: ['id'] },
  { name: 'nutrition_log_entries', key: ['id'] },
  { name: 'water_log_entries', key: ['id'] },
  { name: 'nutrition_targets', key: ['member_id'] },
  { name: 'fitness_profiles', key: ['member_id'] },
  { name: 'body_measurements', key: ['id'] },
  { name: 'progress_photos', key: ['id'] },
  { name: 'notification_reads', key: ['member_id', 'notification_key'] },
  { name: 'assistant_conversations', key: ['id'] },
  { name: 'assistant_messages', key: ['id'] },
]

const money = (prefix: string, value: Money) => ({ [`${prefix}_minor`]: value.amountMinor, currency: value.currency })

/** The app's data as table rows. */
export function toRows(data: MockDatabase): Record<string, Row[]> {
  return {
    trainers: data.trainers.map((t) => ({
      id: t.id, first_name: t.firstName, last_name: t.lastName, specialties: t.specialties, bio: t.bio, phone: t.phone,
      email: t.email, joined_on: t.joinedOn, schedule: t.schedule,
    })),
    // Members cannot read trainer pay, so their copy has no salary to save.
    trainer_compensation: data.trainers.filter((t) => !t.salaryHidden).map((t) => ({ trainer_id: t.id, ...money('monthly_salary', t.monthlySalary) })),
    members: data.members.map((m) => ({
      id: m.id, member_code: m.memberCode, first_name: m.firstName, last_name: m.lastName, email: m.email, phone: m.phone,
      gender: m.gender, date_of_birth: m.dateOfBirth || null, joined_on: m.joinedOn, goal: m.goal, trainer_id: m.trainerId,
      emergency_contact_name: m.emergencyContact.name, emergency_contact_phone: m.emergencyContact.phone,
      archived_at: m.archivedAt, app_invited_at: m.appInvitedAt ?? null,
    })),
    member_notes: data.members.filter((m) => m.notes).map((m) => ({ member_id: m.id, notes: m.notes })),
    member_preferences: Object.entries(data.memberPreferences).map(([memberId, p]) => ({
      member_id: memberId, membership_reminders: p.membershipReminders, activity_reminders: p.activityReminders, announcements: p.announcements,
    })),
    membership_plans: data.membershipPlans.map((p) => ({
      id: p.id, name: p.name, duration_months: p.durationMonths, ...money('price', p.price), discount_percent: p.discountPercent,
      description: p.description, benefits: p.benefits, is_active: p.isActive, created_at: p.createdAt,
    })),
    memberships: data.memberships.map((m) => ({
      id: m.id, member_id: m.memberId, plan_id: m.planId, start_date: m.startDate, end_date: m.endDate, ...money('price', m.price),
      kind: m.kind, created_at: m.createdAt,
    })),
    payments: data.payments.map((p) => ({
      id: p.id, member_id: p.memberId, membership_id: p.membershipId, ...money('amount', p.amount), method: p.method, channel: p.channel,
      status: p.status, paid_at: p.paidAt, receipt_number: p.receiptNumber, transaction_reference: p.transactionReference,
      recorded_by: p.recordedBy, is_simulation: p.isSimulation, notes: p.notes, created_at: p.createdAt,
    })),
    payment_proofs: data.payments.flatMap((p) =>
      p.proof
        ? [{ payment_id: p.id, member_id: p.memberId, storage_path: p.proof.storagePath ?? null, file_name: p.proof.fileName,
            claimed_reference: p.proof.claimedReference, uploaded_at: p.proof.uploadedAt, is_mock: p.proof.isMock }]
        : [],
    ),
    payment_reviews: data.payments.flatMap((p) =>
      p.review
        ? [{ payment_id: p.id, member_id: p.memberId, decision: p.review.decision, reviewed_at: p.review.reviewedAt,
            settlement_verified: p.review.settlementVerified, reason: p.review.reason }]
        : [],
    ),
    attendance: data.attendance.map((a) => ({ id: a.id, member_id: a.memberId, check_in_at: a.checkInAt, check_out_at: a.checkOutAt, method: a.method })),
    expenses: data.expenses.map((e) => ({
      id: e.id, category: e.category, description: e.description, ...money('amount', e.amount), spent_on: e.spentOn, method: e.method,
    })),
    announcements: data.announcements.map((a) => ({
      id: a.id, title: a.title, body: a.body, audience: a.audience, channels: a.channels, status: a.status, is_pinned: a.isPinned,
      published_at: a.publishedAt, created_at: a.createdAt,
    })),
    automation_rules: data.automationRules.map((r) => ({
      id: r.id, kind: r.kind, name: r.name, is_enabled: r.isEnabled, offset_days: r.offsetDays, frequency: r.frequency,
      channels: r.channels, message_template: r.messageTemplate, last_run_at: r.lastRunAt,
    })),
    notification_deliveries: data.deliveries.map((d) => ({
      id: d.id, source_kind: d.source.kind, announcement_id: d.source.kind === 'announcement' ? d.source.id : null,
      automation_rule_id: d.source.kind === 'automation' ? d.source.id : null, label: d.source.label, recipient_count: d.recipientCount,
      channel: d.channel, status: d.status, message: d.message, created_at: d.createdAt,
    })),
    exercises: data.exercises.map((e) => ({
      id: e.id, name: e.name, primary_muscle: e.primaryMuscle, secondary_muscles: e.secondaryMuscles, equipment: e.equipment,
      difficulty: e.difficulty, tracking: e.tracking, instructions: e.instructions, steps: e.steps,
    })),
    foods: data.foods.map((f) => ({
      id: f.id, created_by_member_id: f.createdByMemberId, name: f.name, cuisine: f.cuisine, category: f.category,
      serving_size: f.servingSize, serving_grams: f.servingGrams, calories: f.calories, protein_grams: f.proteinGrams,
      carbs_grams: f.carbsGrams, fat_grams: f.fatGrams, diet: f.diet,
    })),
    workout_templates: data.workoutTemplates.map((t) => ({ id: t.id, name: t.name, description: t.description, level: t.level, days: t.days, created_at: t.createdAt })),
    nutrition_templates: data.nutritionTemplates.map((t) => ({
      id: t.id, name: t.name, description: t.description, calories: t.calories, protein_grams: t.proteinGrams, carbs_grams: t.carbsGrams,
      fat_grams: t.fatGrams, meals: t.meals, created_at: t.createdAt,
    })),
    template_assignments: data.templateAssignments.map((a) => ({
      id: a.id, member_id: a.memberId, kind: a.kind, workout_template_id: a.kind === 'workout' ? a.templateId : null,
      nutrition_template_id: a.kind === 'nutrition' ? a.templateId : null, trainer_id: a.trainerId, assigned_at: a.assignedAt,
    })),
    saved_meals: data.savedMeals.map((s) => ({ id: s.id, member_id: s.memberId, name: s.name, meal: s.meal, items: s.items, created_at: s.createdAt })),
    workout_routines: data.workoutRoutines.map((r) => ({
      id: r.id, member_id: r.memberId, name: r.name, description: r.description, source: r.source, trainer_id: r.trainerId,
      program_id: r.programId, scheduled_days: r.scheduledDays, exercises: r.exercises, created_at: r.createdAt,
    })),
    workout_sessions: data.workoutSessions.map((s) => ({
      id: s.id, member_id: s.memberId, routine_id: s.routineId, name: s.name, started_at: s.startedAt, completed_at: s.completedAt,
      notes: s.notes, paused_ms: s.pausedMs ?? 0, paused_at: s.pausedAt ?? null,
    })),
    // One row per session: its exercises and sets, saved together (see TABLES).
    session_exercises: data.workoutSessions.map((s) => ({ session_id: s.id, exercises: s.exercises })),
    planned_meals: data.plannedMeals.map((p) => ({ id: p.id, member_id: p.memberId, plan_date: p.date, meal: p.meal, name: p.name, source: p.source })),
    planned_meal_items: data.plannedMeals.flatMap((p) =>
      p.items.map((item, position) => ({ id: item.id, member_id: p.memberId, planned_meal_id: p.id, position, food_id: item.foodId, servings: item.servings })),
    ),
    nutrition_log_entries: data.nutritionLog.map((e) => ({
      id: e.id, member_id: e.memberId, entry_date: e.date, meal: e.meal, food_id: e.foodId, servings: e.servings, logged_at: e.loggedAt,
      planned_item_id: e.plannedItemId,
    })),
    water_log_entries: data.waterLog.map((w) => ({ id: w.id, member_id: w.memberId, entry_date: w.date, millilitres: w.millilitres })),
    nutrition_targets: data.nutritionTargets.map((t) => ({
      member_id: t.memberId, calories: t.calories, protein_grams: t.proteinGrams, carbs_grams: t.carbsGrams, fat_grams: t.fatGrams,
      water_millilitres: t.waterMillilitres, source: t.source,
    })),
    fitness_profiles: data.fitnessProfiles.map((p) => ({
      member_id: p.memberId, height_cm: p.heightCm, activity_level: p.activityLevel, diet: p.diet, goal_weight_kg: p.goalWeightKg,
      goal_body_fat_percent: p.goalBodyFatPercent, goal_waist_cm: p.goalWaistCm,
    })),
    body_measurements: data.bodyMeasurements.map((b) => ({
      id: b.id, member_id: b.memberId, measured_on: b.measuredOn, weight_kg: b.weightKg, body_fat_percent: b.bodyFatPercent,
      waist_cm: b.waistCm, chest_cm: b.chestCm, hips_cm: b.hipsCm, arm_cm: b.armCm, thigh_cm: b.thighCm, shoulders_cm: b.shouldersCm,
    })),
    // Photos without a storage path were never uploaded (demo previews): nothing to save.
    progress_photos: data.progressPhotos.filter((p) => p.storagePath).map((p) => ({
      id: p.id, member_id: p.memberId, taken_on: p.takenOn, pose: p.pose, storage_path: p.storagePath, note: p.note,
    })),
    notification_reads: Object.entries(data.inboxReads).flatMap(([memberId, keys]) => keys.map((key) => ({ member_id: memberId, notification_key: key }))),
    assistant_conversations: data.assistantConversations.map((c) => ({
      id: c.id, member_id: c.memberId, title: c.title, created_at: c.createdAt, updated_at: c.updatedAt,
    })),
    assistant_messages: data.assistantConversations.flatMap((c) =>
      c.messages.map((m) => ({ id: m.id, member_id: c.memberId, conversation_id: c.id, role: m.role, text: m.text, is_demo: m.isDemo, created_at: m.createdAt })),
    ),
  }
}

// --- Loading -------------------------------------------------------------------------------

/** Database timestamps come back in UTC; the app keeps the gym's local offset (see lib/clock). */
const ts = (value: unknown) => (value ? toLocalIso(new Date(String(value))) : null)
const tsReq = (value: unknown) => ts(value) ?? ''
const num = (value: unknown) => (value === null || value === undefined ? null : Number(value))
const cash = (row: Row, prefix: string): Money => ({ amountMinor: Number(row[`${prefix}_minor`]), currency: String(row.currency) })
const str = (value: unknown) => (value === null || value === undefined ? '' : String(value))

/* eslint-disable @typescript-eslint/no-explicit-any -- rows are untyped JSON from the API */
type R = any

/** Builds the app's data from table rows (everything the signed-in user may read). */
export function fromRows(t: Record<string, R[]>): MockDatabase {
  const byKey = <K extends string>(rows: R[], key: K) => new Map<string, R>(rows.map((row) => [String(row[key]), row]))
  const salaries = byKey(t.trainer_compensation, 'trainer_id')
  const proofs = byKey(t.payment_proofs, 'payment_id')
  const reviews = byKey(t.payment_reviews, 'payment_id')
  const itemsByMeal = new Map<string, R[]>()
  for (const item of [...t.planned_meal_items].sort((a, b) => a.position - b.position)) {
    itemsByMeal.set(item.planned_meal_id, [...(itemsByMeal.get(item.planned_meal_id) ?? []), item])
  }
  const setsByExercise = new Map<string, R[]>()
  for (const set of [...t.session_sets].sort((a, b) => a.set_index - b.set_index)) {
    setsByExercise.set(set.session_exercise_id, [...(setsByExercise.get(set.session_exercise_id) ?? []), set])
  }
  const exercisesBySession = new Map<string, R[]>()
  for (const exercise of [...t.session_exercises].sort((a, b) => a.position - b.position)) {
    exercisesBySession.set(exercise.session_id, [...(exercisesBySession.get(exercise.session_id) ?? []), exercise])
  }
  const messagesByConversation = new Map<string, R[]>()
  for (const message of [...t.assistant_messages].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    messagesByConversation.set(message.conversation_id, [...(messagesByConversation.get(message.conversation_id) ?? []), message])
  }
  const notes = byKey(t.member_notes, 'member_id')
  const inboxReads: Record<string, string[]> = {}
  for (const read of t.notification_reads) inboxReads[read.member_id] = [...(inboxReads[read.member_id] ?? []), read.notification_key]

  return {
    trainers: t.trainers.map((r) => {
      const pay = salaries.get(r.id)
      return {
        id: r.id, firstName: r.first_name, lastName: r.last_name, specialties: r.specialties, bio: r.bio, phone: r.phone, email: r.email,
        joinedOn: r.joined_on, schedule: r.schedule,
        monthlySalary: pay ? cash(pay, 'monthly_salary') : { amountMinor: 0, currency: '' },
        ...(pay ? {} : { salaryHidden: true }),
      }
    }),
    members: t.members.map((r) => ({
      id: r.id, memberCode: r.member_code, firstName: r.first_name, lastName: r.last_name, email: r.email, phone: r.phone, gender: r.gender,
      dateOfBirth: str(r.date_of_birth), joinedOn: r.joined_on, goal: r.goal, trainerId: r.trainer_id,
      emergencyContact: { name: r.emergency_contact_name, phone: r.emergency_contact_phone }, notes: str(notes.get(r.id)?.notes),
      archivedAt: ts(r.archived_at), appInvitedAt: ts(r.app_invited_at),
      // Read-only here: only the member changes it, through set_fitness_sharing.
      shareFitnessWithTrainer: r.share_fitness_with_trainer,
    })),
    membershipPlans: t.membership_plans.map((r) => ({
      id: r.id, name: r.name, durationMonths: r.duration_months, price: cash(r, 'price'), discountPercent: Number(r.discount_percent),
      description: r.description, benefits: r.benefits, isActive: r.is_active, createdAt: tsReq(r.created_at),
    })),
    memberships: t.memberships.map((r) => ({
      id: r.id, memberId: r.member_id, planId: r.plan_id, startDate: r.start_date, endDate: r.end_date, price: cash(r, 'price'), kind: r.kind,
      createdAt: tsReq(r.created_at),
    })),
    payments: t.payments.map((r) => {
      const proof = proofs.get(r.id)
      const review = reviews.get(r.id)
      return {
        id: r.id, memberId: r.member_id, membershipId: r.membership_id, amount: cash(r, 'amount'), method: r.method, channel: r.channel,
        status: r.status, createdAt: tsReq(r.created_at), paidAt: ts(r.paid_at), receiptNumber: r.receipt_number,
        transactionReference: r.transaction_reference, recordedBy: r.recorded_by, isSimulation: r.is_simulation, notes: r.notes,
        proof: proof
          ? { fileName: proof.file_name, uploadedAt: tsReq(proof.uploaded_at), claimedReference: proof.claimed_reference, isMock: proof.is_mock, storagePath: proof.storage_path }
          : null,
        review: review
          ? { decision: review.decision, reviewedAt: tsReq(review.reviewed_at), settlementVerified: review.settlement_verified, reason: review.reason }
          : null,
      }
    }),
    attendance: t.attendance.map((r) => ({ id: r.id, memberId: r.member_id, checkInAt: tsReq(r.check_in_at), checkOutAt: ts(r.check_out_at), method: r.method })),
    expenses: t.expenses.map((r) => ({ id: r.id, category: r.category, description: r.description, amount: cash(r, 'amount'), spentOn: r.spent_on, method: r.method })),
    announcements: t.announcements.map((r) => ({
      id: r.id, title: r.title, body: r.body, audience: r.audience, channels: r.channels, status: r.status, createdAt: tsReq(r.created_at),
      publishedAt: ts(r.published_at), isPinned: r.is_pinned,
    })),
    automationRules: t.automation_rules.map((r) => ({
      id: r.id, kind: r.kind, name: r.name, isEnabled: r.is_enabled, offsetDays: r.offset_days, frequency: r.frequency, channels: r.channels,
      messageTemplate: r.message_template, lastRunAt: ts(r.last_run_at),
    })),
    deliveries: t.notification_deliveries.map((r) => ({
      id: r.id, source: { kind: r.source_kind, id: r.announcement_id ?? r.automation_rule_id ?? '', label: r.label }, recipientCount: r.recipient_count,
      channel: r.channel, status: r.status, message: r.message, createdAt: tsReq(r.created_at),
    })),
    exercises: t.exercises.map((r) => ({
      id: r.id, name: r.name, primaryMuscle: r.primary_muscle, secondaryMuscles: r.secondary_muscles, equipment: r.equipment,
      difficulty: r.difficulty, instructions: r.instructions, steps: r.steps, tracking: r.tracking,
    })),
    foods: t.foods.map((r) => ({
      id: r.id, name: r.name, cuisine: r.cuisine, category: r.category, servingSize: r.serving_size, servingGrams: num(r.serving_grams),
      calories: Number(r.calories), proteinGrams: Number(r.protein_grams), carbsGrams: Number(r.carbs_grams), fatGrams: Number(r.fat_grams),
      diet: r.diet, createdByMemberId: r.created_by_member_id,
    })),
    workoutTemplates: t.workout_templates.map((r) => ({ id: r.id, name: r.name, description: r.description, level: r.level, days: r.days, createdAt: tsReq(r.created_at) })),
    nutritionTemplates: t.nutrition_templates.map((r) => ({
      id: r.id, name: r.name, description: r.description, calories: r.calories, proteinGrams: r.protein_grams, carbsGrams: r.carbs_grams,
      fatGrams: r.fat_grams, meals: r.meals, createdAt: tsReq(r.created_at),
    })),
    templateAssignments: t.template_assignments.map((r) => ({
      id: r.id, memberId: r.member_id, kind: r.kind, templateId: r.workout_template_id ?? r.nutrition_template_id, trainerId: r.trainer_id,
      assignedAt: tsReq(r.assigned_at),
    })),
    savedMeals: t.saved_meals.map((r) => ({ id: r.id, memberId: r.member_id, name: r.name, meal: r.meal, items: r.items, createdAt: tsReq(r.created_at) })),
    workoutRoutines: t.workout_routines.map((r) => ({
      id: r.id, memberId: r.member_id, name: r.name, description: r.description, source: r.source, trainerId: r.trainer_id, programId: r.program_id,
      scheduledDays: r.scheduled_days, exercises: r.exercises, createdAt: tsReq(r.created_at),
    })),
    workoutSessions: t.workout_sessions.map((r) => ({
      id: r.id, memberId: r.member_id, routineId: r.routine_id, name: r.name, startedAt: tsReq(r.started_at), completedAt: ts(r.completed_at),
      notes: r.notes, pausedMs: Number(r.paused_ms), pausedAt: ts(r.paused_at),
      exercises: (exercisesBySession.get(r.id) ?? []).map((e) => ({
        exerciseId: e.exercise_id, restSeconds: e.rest_seconds,
        sets: (setsByExercise.get(e.id) ?? []).map((s) => ({
          id: s.id, reps: s.reps, weightKg: num(s.weight_kg), durationMinutes: num(s.duration_minutes), completed: s.completed,
        })),
      })),
    })),
    plannedMeals: t.planned_meals.map((r) => ({
      id: r.id, memberId: r.member_id, date: r.plan_date, meal: r.meal, name: r.name, source: r.source,
      items: (itemsByMeal.get(r.id) ?? []).map((i) => ({ id: i.id, foodId: i.food_id, servings: Number(i.servings) })),
    })),
    nutritionLog: t.nutrition_log_entries.map((r) => ({
      id: r.id, memberId: r.member_id, date: r.entry_date, meal: r.meal, foodId: r.food_id, servings: Number(r.servings), loggedAt: tsReq(r.logged_at),
      plannedItemId: r.planned_item_id,
    })),
    waterLog: t.water_log_entries.map((r) => ({ id: r.id, memberId: r.member_id, date: r.entry_date, millilitres: r.millilitres })),
    nutritionTargets: t.nutrition_targets.map((r) => ({
      memberId: r.member_id, calories: r.calories, proteinGrams: r.protein_grams, carbsGrams: r.carbs_grams, fatGrams: r.fat_grams,
      waterMillilitres: r.water_millilitres, source: r.source,
    })),
    fitnessProfiles: t.fitness_profiles.map((r) => ({
      memberId: r.member_id, heightCm: num(r.height_cm), activityLevel: r.activity_level, diet: r.diet, goalWeightKg: num(r.goal_weight_kg),
      goalBodyFatPercent: num(r.goal_body_fat_percent), goalWaistCm: num(r.goal_waist_cm),
    })),
    bodyMeasurements: t.body_measurements.map((r) => ({
      id: r.id, memberId: r.member_id, measuredOn: r.measured_on, weightKg: num(r.weight_kg), bodyFatPercent: num(r.body_fat_percent),
      waistCm: num(r.waist_cm), chestCm: num(r.chest_cm), hipsCm: num(r.hips_cm), armCm: num(r.arm_cm), thighCm: num(r.thigh_cm),
      shouldersCm: num(r.shoulders_cm),
    })),
    // dataUrl is filled with a short-lived signed URL when the photos are shown.
    progressPhotos: t.progress_photos.map((r) => ({ id: r.id, memberId: r.member_id, takenOn: r.taken_on, pose: r.pose, note: r.note, storagePath: r.storage_path, dataUrl: '' })),
    assistantConversations: t.assistant_conversations.map((r) => ({
      id: r.id, memberId: r.member_id, title: r.title, createdAt: tsReq(r.created_at), updatedAt: tsReq(r.updated_at),
      messages: (messagesByConversation.get(r.id) ?? []).map((m) => ({ id: m.id, role: m.role, text: m.text, createdAt: tsReq(m.created_at), isDemo: m.is_demo })),
    })),
    inboxReads,
    memberNotifications: t.member_notifications.map((r) => ({
      id: r.id, memberId: r.member_id, kind: r.kind, title: r.title, body: r.body, href: r.href, createdAt: tsReq(r.created_at),
    })),
    memberPreferences: Object.fromEntries(t.member_preferences.map((r) => [r.member_id, {
      membershipReminders: r.membership_reminders, activityReminders: r.activity_reminders, announcements: r.announcements,
    }])),
    linkedMemberIds: t.profiles.filter((p) => p.member_id).map((p) => p.member_id),
  }
}

/** Tables read on sign-in (the `session_*` children are joined into workout sessions). */
export const LOAD_TABLES = [
  ...TABLES.map((table) => table.name),
  'session_sets',
  'profiles',
  'member_notifications',
] as const
