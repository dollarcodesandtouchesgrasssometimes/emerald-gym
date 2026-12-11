import { formatNumber } from '@/lib/format'
import type { AssistantProvider, AssistantReply, AssistantRequest } from './assistant-provider'

/**
 * DEMONSTRATION PROVIDER — NOT AI. Picks a predefined answer by matching keywords. Some
 * answers fill in the member's own numbers (a progress summary), which is plain template
 * text, not analysis by a model. The UI labels every answer as a demo.
 */

const round = (value: number) => formatNumber(Math.round(value))
const decimal = (value: number) => formatNumber(value, { maximumFractionDigits: 1 })

function progressSummary({ context }: AssistantRequest): string {
  const { nutrition, workouts, weight, water } = context
  const lines = [`Here is a summary of what you have logged, ${context.firstName}:`]
  lines.push(`• Workouts: ${workouts.thisWeek} in the last 7 days and ${workouts.last30Days} in the last 30 days.${workouts.nextRoutine ? ` Next up: ${workouts.nextRoutine}.` : ''}`)
  if (weight.currentKg !== null) {
    const change = weight.change30DaysKg
    lines.push(`• Weight: ${decimal(weight.currentKg)} kg${change !== null ? ` (${change > 0 ? '+' : change < 0 ? '−' : ''}${decimal(Math.abs(change))} kg over about 30 days)` : ''}${weight.goalKg ? `, goal ${weight.goalKg} kg` : ''}.`)
  } else lines.push('• Weight: no weigh-ins yet. Log one on Body Progress to see trends.')
  if (nutrition.averageCalories !== null) {
    lines.push(`• Food: about ${round(nutrition.averageCalories)} kcal and ${round(nutrition.averageProtein ?? 0)} g protein a day on the ${nutrition.loggedDays} days you logged, against targets of ${round(nutrition.targetCalories)} kcal and ${nutrition.targetProtein} g.`)
  } else lines.push('• Food: nothing logged in the last 7 days.')
  lines.push(`• Water: about ${decimal(water.averageMillilitres / 1000)} L a day against a ${decimal(water.goalMillilitres / 1000)} L goal.`)
  lines.push('Consistency matters more than any single day. Your trainer can help you adjust your plan.')
  return lines.join('\n')
}

function workoutIdea({ context }: AssistantRequest): string {
  if (context.workouts.routineNames.length) {
    return `You already have routines set up (${context.workouts.routineNames.slice(0, 3).join(', ')}). A simple idea for an extra day:\n• 5 minutes easy cardio to warm up\n• Goblet squat 3 × 10\n• Push-ups 3 × 8–12 (use a bench to make them easier)\n• One-arm dumbbell row 3 × 10 each side\n• Plank 3 × 30–45 seconds\n• 10 minutes incline walk\nPick weights you could lift 2–3 more times at the end of each set. Ask your trainer before adding extra days to a plan they wrote.`
  }
  return 'A balanced full-body session for most beginners:\n• 5 minutes easy cardio to warm up\n• Leg press 3 × 12\n• Dumbbell bench press 3 × 10\n• Lat pulldown 3 × 12\n• Plank 3 × 30 seconds\n• 10–15 minutes incline walk\nThe Full body (3 days) program on the Workout page turns this into a weekly routine.'
}

function mealIdea({ context }: AssistantRequest): string {
  const veg = /vegan|vegetarian/i.test(context.diet)
  const ideas = veg
    ? ['Besan chilla with curd (about 25 g protein)', 'Palak paneer with 2 chapati and salad', 'Tofu bhurji with quinoa or brown rice', 'Sprouts salad with roasted chana as a snack']
    : ['Grilled chicken, rice and salad', 'Egg bhurji with 2 chapati', 'Fish curry with steamed rice and vegetables', 'Greek yogurt with berries as a snack']
  return `Some balanced ideas${context.diet !== 'No preference' ? ` for a ${context.diet.toLowerCase()} diet` : ''}:\n${ideas.map((idea) => `• ${idea}`).join('\n')}\nTry to include a protein source, vegetables and a carbohydrate at main meals. Values in the food database are illustrative, so treat totals as estimates.`
}

function proteinAnswer({ context }: AssistantRequest): string {
  return `Your current protein target is ${context.nutrition.targetProtein} g a day. Many guidelines for active adults suggest roughly 1.2–2.0 g per kg of body weight, spread over 3–4 meals. Easy sources: dal, paneer, curd, eggs, chicken, fish, tofu, sprouts and whey. If you have kidney disease or another medical condition, check your protein intake with a doctor or dietitian.`
}

function waterAnswer({ context }: AssistantRequest): string {
  return `Your water goal is ${decimal(context.water.goalMillilitres / 1000)} L and you are averaging about ${decimal(context.water.averageMillilitres / 1000)} L. Needs vary with body size, heat and training. A practical habit: a glass on waking, one with each meal, and sips during workouts. Pale-yellow urine is a common rough guide.`
}

function restAnswer(): string {
  return 'Muscles adapt between sessions, not during them. Most people do well with 7–9 hours of sleep and at least one rest day a week. Training the same muscle group hard on consecutive days is usually not needed; a split like Upper/Lower or Push/Pull/Legs spreads the work out. Light walking on rest days is fine.'
}

function explainExercise(request: AssistantRequest): string | null {
  const question = request.question.toLowerCase()
  const match = request.exerciseLibrary.find((exercise) => question.includes(exercise.name.toLowerCase()) || question.includes(exercise.name.toLowerCase().split(' ').slice(-1)[0]))
  if (!match) return null
  return `${match.name}: ${match.instructions}\n${match.steps.map((step, index) => `${index + 1}. ${step}`).join('\n')}\nStart light and ask a trainer to check your form. Stop if you feel sharp pain.`
}

const topics: { test: RegExp; answer: (request: AssistantRequest) => string }[] = [
  { test: /progress|summar|how am i doing|my week|doing so far/i, answer: progressSummary },
  { test: /meal|eat|food|breakfast|lunch|dinner|snack|recipe/i, answer: mealIdea },
  { test: /protein/i, answer: proteinAnswer },
  { test: /water|hydrat|drink/i, answer: waterAnswer },
  { test: /rest|sleep|recover|sore/i, answer: restAnswer },
  { test: /workout|routine|exercise idea|train today|session|program/i, answer: workoutIdea },
]

export const demoAssistantProvider: AssistantProvider = {
  name: 'Demo answers',
  isLive: false,
  async reply(request): Promise<AssistantReply> {
    const explanation = /how (do|to)|explain|form|technique|what is/i.test(request.question) ? explainExercise(request) : null
    if (explanation) return { text: explanation, isDemo: true }
    const topic = topics.find((item) => item.test.test(request.question))
    if (topic) return { text: topic.answer(request), isDemo: true }
    return {
      text: 'This demo only has predefined answers for a few topics: workout ideas, meal ideas, how to do an exercise (name it, e.g. “How do I do a Romanian deadlift?”), protein, water, rest, and a summary of your progress. Try one of the suggested questions.',
      isDemo: true,
    }
  },
}
