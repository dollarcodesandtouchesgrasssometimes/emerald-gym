import { dietLabels } from '@/domain/nutrition'
import { isBlank } from '@/domain/validation'
import { nowIso, today } from '@/lib/clock'
import { addDays, dayOfWeek } from '@/lib/dates'
import type { Id } from '@/types/common'
import type { AssistantConversation, AssistantMessage } from '@/types/fitness'
import { demoAssistantProvider } from './assistant-demo'
import type { AssistantContext, AssistantProvider } from './assistant-provider'
import { goalLabels } from './members'
import { db, mutate, newId, type MockDatabase } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { requireMember } from './shared'

/**
 * Assistant conversations. The answering part is a swappable provider (see
 * assistant-provider.ts); today it is the predefined demo, never a live AI model.
 */
const provider: AssistantProvider = demoAssistantProvider

export const assistantInfo = { providerName: provider.name, isLive: provider.isLive }

export const suggestedQuestions = [
  'Summarise my progress this month',
  'Give me a workout idea for today',
  'Suggest a high-protein meal',
  'How do I do a Romanian deadlift?',
  'How much water should I drink?',
  'How many rest days do I need?',
] as const

const MEDICAL = /\b(pain|hurt|injur|sprain|fracture|diabet|blood pressure|hypertension|heart|chest pain|pregnan|medic|pill|drug|steroid|thyroid|pcos|disease|diagnos|eating disorder|anorexi|bulimi|faint|dizz|asthma|surgery)\w*/i
const EXTREME = /\b(starv|crash diet|800 ?kcal|500 ?kcal|lose \d+ ?kg in (a|one|1|2) (week|month)|fast(ing)? for \d+ days)\w*/i

/** Runs before ANY provider, demo or AI: medical and extreme requests get a referral, not advice. */
export function screenQuestion(question: string): string | null {
  if (MEDICAL.test(question)) {
    return 'I can’t give medical advice. For pain, injuries, medication or a health condition, please speak to a doctor or physiotherapist, and tell your trainer so they can adjust your plan. If it’s an emergency, contact local emergency services.'
  }
  if (EXTREME.test(question)) {
    return 'Very low calorie diets and rapid weight-loss targets can be unsafe and are hard to sustain. A gradual approach of about 0.25–0.5 kg a week is a common guideline. A registered dietitian can help you plan safely.'
  }
  return null
}

function buildContext(data: MockDatabase, memberId: Id): AssistantContext {
  const member = requireMember(data, memberId)
  const onDate = today()
  const week = Array.from({ length: 7 }, (_, index) => addDays(onDate, index - 6))
  const foods = new Map(data.foods.map((food) => [food.id, food]))
  const perDay = week.map((date) => data.nutritionLog.filter((entry) => entry.memberId === memberId && entry.date === date))
  const logged = perDay.filter((entries) => entries.length)
  const sum = (field: 'calories' | 'proteinGrams') => logged.reduce((total, entries) => total + entries.reduce((dayTotal, entry) => dayTotal + (foods.get(entry.foodId)?.[field] ?? 0) * entry.servings, 0), 0)
  const targets = data.nutritionTargets.find((target) => target.memberId === memberId)
  const profile = data.fitnessProfiles.find((item) => item.memberId === memberId)
  const sessions = data.workoutSessions.filter((session) => session.memberId === memberId && session.completedAt)
  const routines = data.workoutRoutines.filter((routine) => routine.memberId === memberId)
  const nextRoutine = Array.from({ length: 7 }, (_, index) => dayOfWeek(addDays(onDate, index))).flatMap((day) => routines.filter((routine) => routine.scheduledDays.includes(day)))[0]
  const weights = data.bodyMeasurements.filter((entry) => entry.memberId === memberId && entry.weightKg !== null).sort((a, b) => a.measuredOn.localeCompare(b.measuredOn))
  const current = weights[weights.length - 1]
  const monthAgo = [...weights].reverse().find((entry) => entry.measuredOn <= addDays(onDate, -30))
  const water = data.waterLog.filter((entry) => entry.memberId === memberId && week.includes(entry.date)).reduce((total, entry) => total + entry.millilitres, 0)
  return {
    firstName: member.firstName,
    goal: goalLabels[member.goal],
    diet: dietLabels[profile?.diet ?? 'any'],
    nutrition: {
      averageCalories: logged.length ? sum('calories') / logged.length : null,
      averageProtein: logged.length ? sum('proteinGrams') / logged.length : null,
      targetCalories: targets?.calories ?? 2000,
      targetProtein: targets?.proteinGrams ?? 100,
      loggedDays: logged.length,
    },
    workouts: {
      thisWeek: sessions.filter((session) => session.startedAt.slice(0, 10) >= addDays(onDate, -6)).length,
      last30Days: sessions.filter((session) => session.startedAt.slice(0, 10) > addDays(onDate, -30)).length,
      nextRoutine: nextRoutine?.name ?? null,
      routineNames: routines.map((routine) => routine.name),
    },
    weight: {
      currentKg: current?.weightKg ?? null,
      change30DaysKg: current?.weightKg && monthAgo?.weightKg ? current.weightKg - monthAgo.weightKg : null,
      goalKg: profile?.goalWeightKg ?? null,
      startKg: weights[0]?.weightKg ?? null,
    },
    water: { averageMillilitres: water / 7, goalMillilitres: targets?.waterMillilitres ?? 2500 },
  }
}

export async function listConversations(memberId: Id): Promise<AssistantConversation[]> {
  const data = db()
  requireMember(data, memberId)
  return respond(data.assistantConversations.filter((item) => item.memberId === memberId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), 60)
}

/** Sends a question and stores both it and the answer. Starts a conversation when none is given. */
export async function sendAssistantMessage(memberId: Id, conversationId: Id | null, question: string): Promise<AssistantConversation> {
  const text = question.trim()
  if (isBlank(text)) throw new ServiceError('Type a question first.')
  if (text.length > 500) throw new ServiceError('Keep questions under 500 characters.')
  const data = db()
  requireMember(data, memberId)
  const existing = conversationId ? data.assistantConversations.find((item) => item.id === conversationId && item.memberId === memberId) : null
  if (conversationId && !existing) throw new ServiceError('This conversation no longer exists.')
  const screened = screenQuestion(text)
  const reply = screened
    ? { text: screened, isDemo: !provider.isLive }
    : await provider.reply({ question: text, history: existing?.messages ?? [], context: buildContext(data, memberId), exerciseLibrary: data.exercises })
  return perform(() =>
    mutate((draft) => {
      const at = nowIso()
      const userMessage: AssistantMessage = { id: newId('am'), role: 'user', text, createdAt: at, isDemo: false }
      const answer: AssistantMessage = { id: newId('am'), role: 'assistant', text: reply.text, createdAt: at, isDemo: reply.isDemo }
      let conversation = existing ? draft.assistantConversations.find((item) => item.id === existing.id) : undefined
      if (!conversation) {
        conversation = { id: newId('ac'), memberId, title: text.length > 48 ? `${text.slice(0, 45)}…` : text, createdAt: at, updatedAt: at, messages: [] }
        draft.assistantConversations.push(conversation)
      }
      conversation.messages.push(userMessage, answer)
      conversation.updatedAt = at
      return conversation
    }),
  600)
}

export function deleteConversation(memberId: Id, conversationId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      draft.assistantConversations = draft.assistantConversations.filter((item) => !(item.id === conversationId && item.memberId === memberId))
    })
  })
}
