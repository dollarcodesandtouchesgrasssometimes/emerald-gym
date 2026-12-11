import { describe, expect, it } from 'vitest'
import { membershipBalance } from '@/domain/payments'
import { today } from '@/lib/clock'
import { checkIn } from './attendance'
import { assignTemplate } from './fitness'
import { getMemberAttendance, getMemberInbox, getMembershipOverview, getNotificationPreferences, listMemberPayments, requestRenewal, saveNotificationPreferences, submitManualPayment } from './member-portal'
import { assignMembership } from './memberships'
import { archiveMembers, createMember, emptyMemberInput } from './members'
import { db } from './mock-db'
import { addWater, deleteWater, getMealPlanWeek, getNutritionDay, logPlannedMeals, savePlannedMeal } from './nutrition'
import { approvePayment, rejectPayment } from './payments'
import { getSession, getWorkoutOverview, startSession } from './workouts'

/**
 * The cross-portal workflows from the Day 2 brief, run against the mock services the
 * screens use. Owner and member calls share one in-memory database, as they will share
 * Supabase later. Tests run in order and build on each other.
 */
describe('owner and member portals share one set of records', () => {
  let memberId = ''
  let membershipId = ''
  let paymentId = ''
  const plan = () => db().membershipPlans.find((item) => item.isActive)!

  it('1. owner creates a member and assigns a membership', async () => {
    const member = await createMember({ ...emptyMemberInput, firstName: 'Test', lastName: 'Member', phone: '9876501234', email: 'test.member@example.com' })
    memberId = member.id
    const membership = await assignMembership({ memberId, planId: plan().id, startDate: today(), discountPercent: 0, payment: null })
    membershipId = membership.id
    const overview = await getMembershipOverview(memberId)
    expect(overview.current?.membership.id).toBe(membershipId)
  })

  it('2. member submits a manual payment; it stays unpaid while under review', async () => {
    const payment = await submitManualPayment(memberId, { membershipId, method: 'upi', reference: 'UPI98765XYZ', proof: null })
    paymentId = payment.id
    expect(payment.status).toBe('under_review')
    const membership = db().memberships.find((item) => item.id === membershipId)!
    expect(membershipBalance(membership, db().payments, today()).paid.amountMinor).toBe(0)
    // A second claim for the same term is refused while the first is being verified.
    await expect(submitManualPayment(memberId, { membershipId, method: 'upi', reference: 'UPI00000ABC', proof: null })).rejects.toThrow(/already being verified/)
  })

  it('3. owner must confirm the money arrived before approving', async () => {
    await expect(approvePayment(paymentId, { settlementVerified: false, note: '' })).rejects.toThrow(/actually reached/)
    const approved = await approvePayment(paymentId, { settlementVerified: true, note: 'Seen in bank app' })
    expect(approved.status).toBe('paid')
    expect(approved.receiptNumber).toBeTruthy()
    await expect(approvePayment(paymentId, { settlementVerified: true, note: '' })).rejects.toThrow(/Only payments waiting/)
    await expect(rejectPayment(paymentId, 'late')).rejects.toThrow(/Only payments waiting/)
  })

  it('4. member sees the payment as paid and nothing owed', async () => {
    const payments = await listMemberPayments(memberId)
    expect(payments.find((row) => row.payment.id === paymentId)?.payment.status).toBe('paid')
    const membership = db().memberships.find((item) => item.id === membershipId)!
    expect(membershipBalance(membership, db().payments, today()).due.amountMinor).toBe(0)
  })

  it('member renewal books the next term after the current one', async () => {
    const renewal = await requestRenewal(memberId, plan().id)
    const current = db().memberships.find((item) => item.id === membershipId)!
    expect(renewal.startDate > current.endDate).toBe(true)
    expect(renewal.kind).toBe('renewal')
  })

  it('5–6. owner records attendance and the member sees the visit', async () => {
    const record = await checkIn(memberId, 'manual')
    const attendance = await getMemberAttendance(memberId, today().slice(0, 7))
    expect(attendance.records.some((item) => item.id === record.id)).toBe(true)
    expect(attendance.isInside).toBe(true)
  })

  it('7–8. owner assigns a workout template and the member sees it', async () => {
    const template = db().workoutTemplates[0]
    await assignTemplate('workout', template.id, [memberId], null)
    const overview = await getWorkoutOverview(memberId)
    expect(overview.programs.find((program) => program.id === template.id)?.isAssigned).toBe(true)
  })

  it('9–10. owner assigns a nutrition template and the member sees it', async () => {
    const template = db().nutritionTemplates[0]
    await assignTemplate('nutrition', template.id, [memberId], null)
    const week = await getMealPlanWeek(memberId, today())
    expect(week.trainerPlan?.id).toBe(template.id)
  })
})

describe('nutrition rules', () => {
  const memberId = 'm01'

  it('logs a planned meal once, even if "I ate this" is pressed twice', async () => {
    const food = db().foods.find((item) => item.createdByMemberId === null)!
    const planned = await savePlannedMeal(memberId, { date: today(), meal: 'snack', name: 'Test snack', items: [{ foodId: food.id, servings: 2 }] })
    const before = (await getNutritionDay(memberId, today())).totals.calories
    expect(await logPlannedMeals(memberId, [planned.id])).toEqual({ added: 1, skipped: 0 })
    expect(await logPlannedMeals(memberId, [planned.id])).toEqual({ added: 0, skipped: 1 })
    const after = (await getNutritionDay(memberId, today())).totals.calories
    expect(after - before).toBeCloseTo(food.calories * 2)
  })

  it('totals water and removes an entry on undo', async () => {
    const start = (await getNutritionDay(memberId, today())).water.total
    await addWater(memberId, today(), 250)
    await addWater(memberId, today(), 500)
    const day = await getNutritionDay(memberId, today())
    expect(day.water.total).toBe(start + 750)
    await deleteWater(memberId, day.water.entries[day.water.entries.length - 1].id)
    expect((await getNutritionDay(memberId, today())).water.total).toBe(start + 250)
    await expect(addWater(memberId, today(), 0)).rejects.toThrow()
  })
})

describe('member data stays private to its member', () => {
  it('does not return another member’s workout', async () => {
    const session = await startSession('m01', { empty: true })
    await expect(getSession('m05', session.id)).resolves.toBeNull()
  })
})

describe('Day 4 owner tools and member preferences', () => {
  it('bulk archive archives in one step and skips members already archived', async () => {
    const ids = db().members.filter((member) => !member.archivedAt && member.id !== 'm01').slice(-2).map((member) => member.id)
    await expect(archiveMembers(ids)).resolves.toBe(2)
    await expect(archiveMembers(ids)).resolves.toBe(0)
    expect(db().members.filter((member) => ids.includes(member.id)).every((member) => member.archivedAt)).toBe(true)
  })

  it('a member who turns announcements off only sees pinned notices', async () => {
    const before = (await getMemberInbox('m01')).items.filter((item) => item.kind === 'announcement').length
    await saveNotificationPreferences('m01', { membershipReminders: true, activityReminders: true, announcements: false })
    const after = (await getMemberInbox('m01')).items.filter((item) => item.kind === 'announcement')
    expect(after.length).toBeLessThanOrEqual(before)
    expect(after.every((item) => item.isPinned)).toBe(true)
    await expect(getNotificationPreferences('m01')).resolves.toMatchObject({ announcements: false })
  })
})
