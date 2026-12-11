import { addDays } from '@/lib/dates'
import type {
  AssistantConversation,
  BodyMeasurement,
  Exercise,
  FitnessProfile,
  Food,
  FoodCategory,
  MealType,
  NutritionLogEntry,
  NutritionTargets,
  NutritionTemplate,
  PlannedMeal,
  RoutineExercise,
  SavedMeal,
  SessionExercise,
  TemplateAssignment,
  WaterLogEntry,
  WorkoutRoutine,
  WorkoutSession,
  WorkoutTemplate,
} from '@/types/fitness'
import { MOCK_TODAY } from './anchor'
import { attendance } from './gym'

/**
 * Fitness mock data. The richest history belongs to the demo member Ananya Iyer (m01),
 * whose trainer is Deepa (t01). Her workout sessions are derived from her attendance, so
 * every logged workout happened on a day she checked in. Only `services/` may import this.
 *
 * NUTRITION VALUES ARE ILLUSTRATIVE: rounded, typical values for a home-style serving.
 * Real values vary by recipe and brand. The UI says so wherever foods are shown.
 */

const DEMO_MEMBER = 'm01'
const SEED_TIME = '2026-09-01T10:00:00+05:30'

// --- Exercise library --------------------------------------------------------

type ExerciseSeed = Omit<Exercise, 'secondaryMuscles' | 'tracking'> & Partial<Pick<Exercise, 'secondaryMuscles' | 'tracking'>>

const exerciseSeeds: ExerciseSeed[] = [
  { id: 'ex01', name: 'Barbell back squat', primaryMuscle: 'legs', secondaryMuscles: ['glutes', 'core'], equipment: 'barbell', difficulty: 'intermediate',
    instructions: 'The classic lower-body strength lift.',
    steps: ['Set the bar on your upper back and grip it just outside the shoulders.', 'Stand with feet shoulder-width apart, toes slightly out.', 'Brace your core, then sit back and down until thighs are about parallel.', 'Drive up through the whole foot, keeping the chest up.'] },
  { id: 'ex02', name: 'Romanian deadlift', primaryMuscle: 'legs', secondaryMuscles: ['glutes', 'back'], equipment: 'barbell', difficulty: 'intermediate',
    instructions: 'Hip hinge for hamstrings and glutes.',
    steps: ['Hold the bar at hip height with a shoulder-width grip.', 'Soften the knees and push the hips back, sliding the bar down the thighs.', 'Stop when you feel a strong hamstring stretch, back flat.', 'Squeeze the glutes to return to standing.'] },
  { id: 'ex03', name: 'Dumbbell bench press', primaryMuscle: 'chest', secondaryMuscles: ['shoulders', 'triceps'], equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Chest press with a natural range of motion.',
    steps: ['Lie on a flat bench with a dumbbell in each hand at chest level.', 'Press the dumbbells up until arms are straight over the chest.', 'Lower slowly until elbows are just below the bench.', 'Keep feet flat and shoulder blades pulled back.'] },
  { id: 'ex04', name: 'Lat pulldown', primaryMuscle: 'back', secondaryMuscles: ['biceps'], equipment: 'cable', difficulty: 'beginner',
    instructions: 'Vertical pull for the lats.',
    steps: ['Grip the bar wider than shoulder-width and sit with thighs under the pads.', 'Lean back slightly and pull the bar to the upper chest.', 'Squeeze the shoulder blades down and back.', 'Let the bar rise under control until arms are straight.'] },
  { id: 'ex05', name: 'Seated cable row', primaryMuscle: 'back', secondaryMuscles: ['biceps'], equipment: 'cable', difficulty: 'beginner',
    instructions: 'Horizontal pull for the mid-back.',
    steps: ['Sit tall with knees slightly bent and hold the handle.', 'Pull the handle to the lower ribs, elbows close to the body.', 'Pause and squeeze the shoulder blades together.', 'Return slowly without rounding the back.'] },
  { id: 'ex06', name: 'Overhead dumbbell press', primaryMuscle: 'shoulders', secondaryMuscles: ['triceps'], equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Vertical press for the shoulders.',
    steps: ['Sit or stand with dumbbells at shoulder height, palms forward.', 'Brace your core and press overhead until arms are straight.', 'Lower to shoulder height under control.', 'Avoid arching the lower back.'] },
  { id: 'ex07', name: 'Walking lunge', primaryMuscle: 'legs', secondaryMuscles: ['glutes'], equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Single-leg strength and balance.',
    steps: ['Hold dumbbells at your sides and stand tall.', 'Step forward and lower the back knee towards the floor.', 'Push through the front heel and step the back leg through.', 'Alternate legs for the set.'] },
  { id: 'ex08', name: 'Leg press', primaryMuscle: 'legs', secondaryMuscles: ['glutes'], equipment: 'machine', difficulty: 'beginner',
    instructions: 'Machine squat pattern, easy to learn.',
    steps: ['Sit with your back flat and feet hip-width on the platform.', 'Release the safety and lower until knees reach about 90 degrees.', 'Press the platform away without locking the knees.', 'Keep your lower back against the pad.'] },
  { id: 'ex09', name: 'Plank', primaryMuscle: 'core', equipment: 'bodyweight', difficulty: 'beginner', tracking: 'duration',
    instructions: 'Hold for core stability.',
    steps: ['Place forearms under the shoulders and step the feet back.', 'Make a straight line from head to heels.', 'Brace the stomach and squeeze the glutes.', 'Breathe steadily and hold for the set time.'] },
  { id: 'ex10', name: 'Kettlebell swing', primaryMuscle: 'full_body', secondaryMuscles: ['glutes', 'legs'], equipment: 'kettlebell', difficulty: 'intermediate',
    instructions: 'Explosive hip hinge for power and conditioning.',
    steps: ['Stand with feet wider than hips, kettlebell in front.', 'Hike the bell back between the legs, hinging at the hips.', 'Snap the hips forward to float the bell to chest height.', 'Let it fall back into the next hinge.'] },
  { id: 'ex11', name: 'Incline treadmill walk', primaryMuscle: 'cardio', equipment: 'cardio_machine', difficulty: 'beginner', tracking: 'duration',
    instructions: 'Low-impact steady cardio.',
    steps: ['Set the incline to 8–12% and speed to 5–6 km/h.', 'Walk tall without holding the rails.', 'Keep a pace where you can still talk.'] },
  { id: 'ex12', name: 'Rowing machine intervals', primaryMuscle: 'cardio', secondaryMuscles: ['back', 'legs'], equipment: 'cardio_machine', difficulty: 'intermediate', tracking: 'duration',
    instructions: 'Full-body conditioning intervals.',
    steps: ['Strap in and set the damper to 4–6.', 'Drive with the legs first, then lean back and pull to the ribs.', 'Alternate 1 minute hard and 1 minute easy.'] },
  { id: 'ex13', name: 'Dumbbell biceps curl', primaryMuscle: 'biceps', equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Isolation for the biceps.',
    steps: ['Stand with dumbbells at your sides, palms forward.', 'Keep elbows pinned to your sides and curl the weights up.', 'Squeeze at the top, then lower slowly.'] },
  { id: 'ex14', name: 'Cable triceps pushdown', primaryMuscle: 'triceps', equipment: 'cable', difficulty: 'beginner',
    instructions: 'Isolation for the triceps.',
    steps: ['Hold the rope at chest height, elbows by your sides.', 'Push down until the arms are straight.', 'Return slowly, keeping the elbows still.'] },
  { id: 'ex15', name: 'Barbell bench press', primaryMuscle: 'chest', secondaryMuscles: ['shoulders', 'triceps'], equipment: 'barbell', difficulty: 'intermediate',
    instructions: 'The main horizontal pressing lift.',
    steps: ['Lie with eyes under the bar and grip just wider than shoulders.', 'Pull the shoulder blades back and plant the feet.', 'Lower the bar to the lower chest under control.', 'Press back up over the shoulders. Use a spotter for heavy sets.'] },
  { id: 'ex16', name: 'Incline dumbbell press', primaryMuscle: 'chest', secondaryMuscles: ['shoulders'], equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Upper-chest press on a 30° bench.',
    steps: ['Set the bench to about 30 degrees.', 'Press the dumbbells up over the upper chest.', 'Lower until elbows are slightly below the bench.'] },
  { id: 'ex17', name: 'Push-up', primaryMuscle: 'chest', secondaryMuscles: ['shoulders', 'triceps', 'core'], equipment: 'bodyweight', difficulty: 'beginner', tracking: 'reps',
    instructions: 'Bodyweight press you can do anywhere.',
    steps: ['Hands slightly wider than shoulders, body in a straight line.', 'Lower the chest towards the floor, elbows at about 45 degrees.', 'Push back up. Use a bench or knees to make it easier.'] },
  { id: 'ex18', name: 'Cable chest fly', primaryMuscle: 'chest', equipment: 'cable', difficulty: 'beginner',
    instructions: 'Isolation for the chest.',
    steps: ['Set the pulleys at chest height and step forward.', 'With a slight elbow bend, bring the handles together in front.', 'Open the arms slowly to feel the stretch.'] },
  { id: 'ex19', name: 'Conventional deadlift', primaryMuscle: 'back', secondaryMuscles: ['legs', 'glutes', 'core'], equipment: 'barbell', difficulty: 'advanced',
    instructions: 'Full-body pull from the floor.',
    steps: ['Stand with mid-foot under the bar, hip-width stance.', 'Grip just outside the legs, flatten the back, chest up.', 'Push the floor away and stand up, keeping the bar close.', 'Lower by hinging the hips first. Learn this with a coach.'] },
  { id: 'ex20', name: 'Pull-up (assisted)', primaryMuscle: 'back', secondaryMuscles: ['biceps'], equipment: 'machine', difficulty: 'intermediate', tracking: 'reps',
    instructions: 'Vertical pull with machine or band assistance.',
    steps: ['Kneel on the assist pad and grip the bar wider than shoulders.', 'Pull until the chin passes the bar.', 'Lower all the way under control.'] },
  { id: 'ex21', name: 'One-arm dumbbell row', primaryMuscle: 'back', secondaryMuscles: ['biceps'], equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Single-arm row supported on a bench.',
    steps: ['Place one knee and hand on a bench, back flat.', 'Row the dumbbell to the hip.', 'Lower until the arm is straight. Switch sides.'] },
  { id: 'ex22', name: 'Face pull', primaryMuscle: 'shoulders', secondaryMuscles: ['back'], equipment: 'cable', difficulty: 'beginner',
    instructions: 'Rear shoulder and upper-back health.',
    steps: ['Set a rope at face height.', 'Pull towards your forehead, elbows high and wide.', 'Rotate the hands back at the end, then return slowly.'] },
  { id: 'ex23', name: 'Lateral raise', primaryMuscle: 'shoulders', equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Isolation for the side shoulders.',
    steps: ['Hold light dumbbells at your sides.', 'Raise them out to shoulder height with soft elbows.', 'Lower slowly. Avoid swinging.'] },
  { id: 'ex24', name: 'Hammer curl', primaryMuscle: 'biceps', equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Curl with a neutral grip for biceps and forearms.',
    steps: ['Hold dumbbells with palms facing each other.', 'Curl up without moving the elbows.', 'Lower under control.'] },
  { id: 'ex25', name: 'Overhead triceps extension', primaryMuscle: 'triceps', equipment: 'dumbbell', difficulty: 'beginner',
    instructions: 'Triceps stretch and strength.',
    steps: ['Hold one dumbbell overhead with both hands.', 'Lower it behind the head by bending the elbows.', 'Extend back up, elbows pointing forward.'] },
  { id: 'ex26', name: 'Goblet squat', primaryMuscle: 'legs', secondaryMuscles: ['glutes', 'core'], equipment: 'kettlebell', difficulty: 'beginner',
    instructions: 'Beginner-friendly squat holding a weight at the chest.',
    steps: ['Hold a kettlebell or dumbbell at chest height.', 'Squat down between the knees, chest tall.', 'Stand up through the whole foot.'] },
  { id: 'ex27', name: 'Leg curl', primaryMuscle: 'legs', equipment: 'machine', difficulty: 'beginner',
    instructions: 'Isolation for the hamstrings.',
    steps: ['Adjust the pad to sit just above the heels.', 'Curl the pad towards you.', 'Return slowly.'] },
  { id: 'ex28', name: 'Leg extension', primaryMuscle: 'legs', equipment: 'machine', difficulty: 'beginner',
    instructions: 'Isolation for the quadriceps.',
    steps: ['Line the knees up with the machine pivot.', 'Straighten the legs and squeeze the thighs.', 'Lower under control.'] },
  { id: 'ex29', name: 'Hip thrust', primaryMuscle: 'glutes', secondaryMuscles: ['legs'], equipment: 'barbell', difficulty: 'intermediate',
    instructions: 'Strong glute builder.',
    steps: ['Sit with your upper back on a bench, bar over the hips (use a pad).', 'Drive the hips up until the body is flat from shoulders to knees.', 'Pause and squeeze, then lower.'] },
  { id: 'ex30', name: 'Standing calf raise', primaryMuscle: 'legs', equipment: 'machine', difficulty: 'beginner',
    instructions: 'Calf strength.',
    steps: ['Stand with the balls of the feet on the step.', 'Rise as high as you can.', 'Lower the heels below the step for a stretch.'] },
  { id: 'ex31', name: 'Dead bug', primaryMuscle: 'core', equipment: 'bodyweight', difficulty: 'beginner', tracking: 'reps',
    instructions: 'Core control lying on your back.',
    steps: ['Lie on your back, arms up, knees over hips.', 'Lower the opposite arm and leg while the lower back stays down.', 'Return and switch sides.'] },
  { id: 'ex32', name: 'Hanging knee raise', primaryMuscle: 'core', equipment: 'bodyweight', difficulty: 'intermediate', tracking: 'reps',
    instructions: 'Lower-abdominal strength.',
    steps: ['Hang from a bar with straight arms.', 'Raise the knees towards the chest without swinging.', 'Lower slowly.'] },
  { id: 'ex33', name: 'Stationary bike', primaryMuscle: 'cardio', equipment: 'cardio_machine', difficulty: 'beginner', tracking: 'duration',
    instructions: 'Low-impact cardio for warm-ups or steady sessions.',
    steps: ['Set the seat so the knee is slightly bent at the bottom.', 'Pedal at a steady pace you can talk at.'] },
  { id: 'ex34', name: 'Resistance band pull-apart', primaryMuscle: 'shoulders', secondaryMuscles: ['back'], equipment: 'band', difficulty: 'beginner', tracking: 'reps',
    instructions: 'Warm-up for the shoulders and upper back.',
    steps: ['Hold a band at shoulder height with straight arms.', 'Pull it apart until it touches the chest.', 'Return slowly.'] },
  { id: 'ex35', name: 'Cat-cow', primaryMuscle: 'mobility', secondaryMuscles: ['back', 'core'], equipment: 'bodyweight', difficulty: 'beginner', tracking: 'reps',
    instructions: 'Gentle spine mobility for warm-ups and rest days.',
    steps: ['Start on hands and knees, wrists under shoulders.', 'Breathe in and let the belly drop while lifting the chest.', 'Breathe out and round the back towards the ceiling.', 'Move slowly through the range that feels comfortable.'] },
  { id: 'ex36', name: 'Half-kneeling hip flexor stretch', primaryMuscle: 'mobility', secondaryMuscles: ['legs', 'glutes'], equipment: 'bodyweight', difficulty: 'beginner', tracking: 'duration',
    instructions: 'Opens the front of the hip after long periods of sitting.',
    steps: ['Kneel on one knee with the other foot in front.', 'Squeeze the glute of the kneeling side.', 'Shift forward gently until you feel a stretch at the front of the hip.', 'Hold, breathe, then switch sides.'] },
  { id: 'ex37', name: 'Thoracic rotation', primaryMuscle: 'mobility', secondaryMuscles: ['back'], equipment: 'bodyweight', difficulty: 'beginner', tracking: 'reps',
    instructions: 'Upper-back rotation for posture and pressing.',
    steps: ['Lie on your side with knees bent and arms stretched in front.', 'Open the top arm towards the floor behind you, following it with your eyes.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'ex38', name: 'Deep squat hold', primaryMuscle: 'mobility', secondaryMuscles: ['legs'], equipment: 'bodyweight', difficulty: 'beginner', tracking: 'duration',
    instructions: 'Ankle and hip mobility. Hold a support if needed.',
    steps: ['Stand with feet a little wider than shoulders.', 'Lower into a squat as deep as is comfortable, heels down.', 'Use the elbows to gently push the knees out.', 'Hold and breathe, then stand up slowly.'] },
]

export const exercises: Exercise[] = exerciseSeeds.map((seed) => ({
  secondaryMuscles: [],
  tracking: 'weight_reps',
  ...seed,
}))

// --- Gym workout programs (owner templates; members can copy them) ----------------

const set = (exerciseId: string, sets: number, reps: number | null, restSeconds: number, durationMinutes: number | null = null) => ({ exerciseId, sets, reps, durationMinutes, restSeconds })

export const workoutTemplates: WorkoutTemplate[] = [
  {
    id: 'wt01', name: 'Full body (3 days)', level: 'beginner', createdAt: SEED_TIME,
    description: 'Three full-body sessions a week for the first 8 weeks. Machines and dumbbells.',
    days: [
      { name: 'Full body A', exercises: [set('ex08', 3, 12, 90), set('ex03', 3, 10, 90), set('ex04', 3, 12, 60), set('ex09', 3, null, 45, 1)] },
      { name: 'Full body B', exercises: [set('ex26', 3, 10, 90), set('ex06', 3, 10, 60), set('ex05', 3, 12, 60), set('ex11', 1, null, 0, 15)] },
    ],
  },
  {
    id: 'wt02', name: 'Upper / Lower (4 days)', level: 'intermediate', createdAt: SEED_TIME,
    description: 'Four days a week alternating lower and upper body with heavy compound lifts.',
    days: [
      { name: 'Lower', exercises: [set('ex01', 4, 6, 150), set('ex02', 3, 8, 120), set('ex07', 3, 12, 60), set('ex30', 3, 15, 45)] },
      { name: 'Upper', exercises: [set('ex15', 4, 8, 120), set('ex04', 4, 8, 120), set('ex06', 3, 10, 90), set('ex13', 3, 12, 60), set('ex14', 3, 12, 60)] },
    ],
  },
  {
    id: 'wt03', name: 'Conditioning circuit', level: 'intermediate', createdAt: SEED_TIME,
    description: 'Short high-intensity sessions to add to any strength plan.',
    days: [{ name: 'Circuit', exercises: [set('ex10', 5, 15, 45), set('ex12', 1, null, 0, 12), set('ex09', 3, null, 30, 1)] }],
  },
  {
    id: 'wt04', name: 'Push / Pull / Legs (3–6 days)', level: 'intermediate', createdAt: SEED_TIME,
    description: 'Classic split: pressing muscles, pulling muscles and legs on separate days. Run once or twice a week.',
    days: [
      { name: 'Push', exercises: [set('ex15', 4, 8, 120), set('ex16', 3, 10, 90), set('ex06', 3, 10, 90), set('ex23', 3, 15, 45), set('ex14', 3, 12, 60)] },
      { name: 'Pull', exercises: [set('ex04', 4, 10, 90), set('ex21', 3, 10, 60), set('ex22', 3, 15, 45), set('ex24', 3, 12, 60)] },
      { name: 'Legs', exercises: [set('ex01', 4, 8, 150), set('ex02', 3, 10, 120), set('ex27', 3, 12, 60), set('ex30', 3, 15, 45), set('ex31', 3, 10, 45)] },
    ],
  },
  {
    id: 'wt05', name: 'Beginner strength (3 days)', level: 'beginner', createdAt: SEED_TIME,
    description: 'Learn the main lifts with light weights and plenty of rest. Add a little weight only when every set feels controlled.',
    days: [
      { name: 'Strength A', exercises: [set('ex26', 3, 8, 120), set('ex03', 3, 8, 120), set('ex21', 3, 10, 90), set('ex09', 3, null, 45, 1)] },
      { name: 'Strength B', exercises: [set('ex08', 3, 10, 120), set('ex06', 3, 8, 120), set('ex04', 3, 10, 90), set('ex31', 3, 8, 45)] },
      { name: 'Strength C', exercises: [set('ex29', 3, 10, 90), set('ex17', 3, 8, 90), set('ex05', 3, 10, 90), set('ex13', 2, 12, 60), set('ex14', 2, 12, 60)] },
    ],
  },
  {
    id: 'wt06', name: 'General fitness (2–3 days)', level: 'beginner', createdAt: SEED_TIME,
    description: 'Balanced strength, cardio and mobility for everyday health. Good for busy weeks.',
    days: [
      { name: 'Strength & cardio', exercises: [set('ex35', 1, 10, 0), set('ex08', 3, 12, 60), set('ex17', 3, 10, 60), set('ex05', 3, 12, 60), set('ex33', 1, null, 0, 15)] },
      { name: 'Cardio & mobility', exercises: [set('ex11', 1, null, 0, 20), set('ex37', 2, 8, 30), set('ex36', 2, null, 0, 1), set('ex38', 2, null, 0, 1), set('ex09', 3, null, 45, 1)] },
    ],
  },
]

// --- Ananya's routines (built by her trainer Deepa) ----------------------------

const routineSet = (exerciseId: string, sets: number, reps: number | null, restSeconds: number, weightKg: number | null, durationMinutes: number | null = null): RoutineExercise => ({
  exerciseId, sets, reps, durationMinutes, restSeconds, weightKg,
})

export const workoutRoutines: WorkoutRoutine[] = [
  {
    id: 'rt01', memberId: DEMO_MEMBER, name: 'Lower body strength', description: 'Squat-focused lower body day.', source: 'trainer', trainerId: 't01', programId: null,
    scheduledDays: [1], createdAt: SEED_TIME,
    exercises: [routineSet('ex01', 4, 8, 120, 40), routineSet('ex02', 3, 10, 90, 35), routineSet('ex07', 3, 12, 60, 8), routineSet('ex09', 3, null, 45, null, 1)],
  },
  {
    id: 'rt02', memberId: DEMO_MEMBER, name: 'Upper body push & pull', description: 'Balanced upper body day.', source: 'trainer', trainerId: 't01', programId: null,
    scheduledDays: [3], createdAt: SEED_TIME,
    exercises: [routineSet('ex03', 4, 10, 90, 10), routineSet('ex04', 4, 10, 90, 30), routineSet('ex05', 3, 12, 60, 27.5), routineSet('ex06', 3, 10, 60, 7.5)],
  },
  {
    id: 'rt03', memberId: DEMO_MEMBER, name: 'Conditioning', description: 'Swings and intervals.', source: 'trainer', trainerId: 't01', programId: null,
    scheduledDays: [5], createdAt: SEED_TIME,
    exercises: [routineSet('ex10', 5, 15, 60, 12), routineSet('ex12', 1, null, 0, null, 12), routineSet('ex11', 1, null, 0, null, 20)],
  },
]

/**
 * A completed session for every check-in on a day with a scheduled routine. Weights rise
 * slowly over the months, so progress and personal records have a story to tell.
 */
export const workoutSessions: WorkoutSession[] = (() => {
  const visits = attendance
    .filter((record) => record.memberId === DEMO_MEMBER && record.checkOutAt !== null)
    .sort((a, b) => a.checkInAt.localeCompare(b.checkInAt))
  const total = visits.length
  return visits.flatMap((record, visitIndex) => {
    const date = record.checkInAt.slice(0, 10)
    const day = new Date(`${date}T00:00:00Z`).getUTCDay()
    const routine = workoutRoutines.find((candidate) => candidate.scheduledDays.includes(day))
    if (!routine || !record.checkOutAt) return []
    // 0 at the start of her history, 1 today. Earlier sessions used about 75% of today's weights.
    const progress = total > 1 ? visitIndex / (total - 1) : 1
    const roundTo = (value: number, step: number) => Math.round(value / step) * step
    const exercisesDone: SessionExercise[] = routine.exercises.map((item, exerciseIndex) => ({
      exerciseId: item.exerciseId,
      restSeconds: item.restSeconds,
      sets: Array.from({ length: item.sets }, (_, setIndex) => ({
        id: `ss-${date}-${exerciseIndex}-${setIndex}`,
        reps: item.reps === null ? null : Math.max(1, item.reps - (setIndex === item.sets - 1 && visitIndex % 3 === 0 ? 2 : 0)),
        weightKg: item.weightKg === null ? null : roundTo(item.weightKg * (0.75 + 0.25 * progress), 2.5) || 2.5,
        durationMinutes: item.durationMinutes,
        completed: true,
      })),
    }))
    return [{
      id: `ws-${date}`,
      memberId: DEMO_MEMBER,
      routineId: routine.id,
      name: routine.name,
      startedAt: record.checkInAt,
      completedAt: record.checkOutAt,
      exercises: exercisesDone,
      notes: '',
    }]
  })
})()

// --- Foods (per serving; ILLUSTRATIVE values) -------------------------------------

type FoodSeed = [id: string, name: string, cuisine: Food['cuisine'], serving: string, grams: number | null, kcal: number, protein: number, carbs: number, fat: number, diet: Food['diet']]

const foodSeeds: FoodSeed[] = [
  ['f01', 'Oats with milk', 'international', '1 bowl (250 g)', 250, 290, 12, 45, 7, 'vegetarian'],
  ['f02', 'Boiled eggs', 'international', '2 large', 100, 155, 13, 1, 11, 'eggetarian'],
  ['f03', 'Idli with sambar', 'indian', '3 idli + 1 cup sambar', 350, 320, 11, 60, 4, 'vegan'],
  ['f04', 'Masala dosa', 'indian', '1 dosa', 200, 390, 8, 55, 15, 'vegetarian'],
  ['f05', 'Grilled chicken breast', 'international', '150 g', 150, 250, 46, 0, 6, 'non_vegetarian'],
  ['f06', 'Paneer tikka', 'indian', '150 g', 150, 360, 24, 8, 26, 'vegetarian'],
  ['f07', 'Dal with rice', 'indian', '1 plate (350 g)', 350, 450, 16, 78, 8, 'vegan'],
  ['f08', 'Chapati', 'indian', '2 medium', 80, 240, 8, 44, 4, 'vegan'],
  ['f09', 'Greek yogurt', 'international', '1 cup (170 g)', 170, 100, 17, 6, 0, 'vegetarian'],
  ['f10', 'Banana', 'international', '1 medium', 118, 105, 1, 27, 0, 'vegan'],
  ['f11', 'Whey protein shake', 'international', '1 scoop in water', 30, 120, 24, 3, 1.5, 'vegetarian'],
  ['f12', 'Mixed vegetable salad', 'international', '1 bowl (150 g)', 150, 90, 3, 15, 2, 'vegan'],
  ['f13', 'Almonds', 'international', '30 g', 30, 175, 6, 6, 15, 'vegan'],
  ['f14', 'Rajma chawal', 'indian', '1 plate (350 g)', 350, 480, 17, 82, 9, 'vegan'],
  ['f15', 'Poha', 'indian', '1 plate (200 g)', 200, 270, 5, 50, 6, 'vegan'],
  ['f16', 'Upma', 'indian', '1 bowl (200 g)', 200, 250, 6, 40, 7, 'vegetarian'],
  ['f17', 'Aloo paratha with curd', 'indian', '1 paratha + 1/2 cup curd', 230, 380, 10, 50, 15, 'vegetarian'],
  ['f18', 'Chole', 'indian', '1 bowl (200 g)', 200, 270, 11, 38, 8, 'vegan'],
  ['f19', 'Palak paneer', 'indian', '1 bowl (200 g)', 200, 320, 15, 12, 24, 'vegetarian'],
  ['f20', 'Chicken curry', 'indian', '1 bowl (200 g)', 200, 300, 28, 8, 17, 'non_vegetarian'],
  ['f21', 'Fish curry', 'indian', '1 bowl (200 g)', 200, 260, 26, 7, 14, 'non_vegetarian'],
  ['f22', 'Egg bhurji', 'indian', '2 eggs', 120, 210, 14, 4, 15, 'eggetarian'],
  ['f23', 'Steamed rice', 'indian', '1 cup cooked (160 g)', 160, 205, 4, 45, 0.5, 'vegan'],
  ['f24', 'Brown rice', 'international', '1 cup cooked (160 g)', 160, 215, 5, 45, 2, 'vegan'],
  ['f25', 'Curd (dahi)', 'indian', '1 cup (200 g)', 200, 120, 7, 9, 6, 'vegetarian'],
  ['f26', 'Buttermilk (chaas)', 'indian', '1 glass (250 ml)', 250, 60, 3, 5, 3, 'vegetarian'],
  ['f27', 'Vegetable biryani', 'indian', '1 plate (300 g)', 300, 450, 10, 70, 14, 'vegetarian'],
  ['f28', 'Chicken biryani', 'indian', '1 plate (300 g)', 300, 520, 26, 62, 18, 'non_vegetarian'],
  ['f29', 'Sprouts salad', 'indian', '1 bowl (150 g)', 150, 140, 10, 22, 1, 'vegan'],
  ['f30', 'Besan chilla', 'indian', '2 chillas', 150, 260, 13, 30, 9, 'vegan'],
  ['f31', 'Sambar', 'indian', '1 cup (200 g)', 200, 130, 6, 20, 3, 'vegan'],
  ['f32', 'Mixed vegetable sabzi', 'indian', '1 bowl (150 g)', 150, 140, 3, 14, 8, 'vegan'],
  ['f33', 'Masala chai with sugar', 'indian', '1 cup (150 ml)', 150, 90, 3, 12, 3, 'vegetarian'],
  ['f34', 'Roasted chana', 'indian', '30 g', 30, 110, 6, 18, 2, 'vegan'],
  ['f35', 'Samosa', 'indian', '1 piece', 80, 260, 4, 26, 16, 'vegan'],
  ['f36', 'Tofu bhurji', 'indian', '1 bowl (150 g)', 150, 200, 17, 6, 12, 'vegan'],
  ['f37', 'Whole-wheat toast with peanut butter', 'international', '2 slices + 1 tbsp', 76, 290, 12, 30, 13, 'vegan'],
  ['f38', 'Scrambled eggs on toast', 'international', '2 eggs + 1 slice', 140, 300, 17, 16, 18, 'eggetarian'],
  ['f39', 'Chicken salad bowl', 'international', '1 bowl (300 g)', 300, 380, 35, 18, 18, 'non_vegetarian'],
  ['f40', 'Pasta with tomato sauce', 'international', '1 plate (250 g)', 250, 420, 13, 72, 9, 'vegan'],
  ['f41', 'Tuna sandwich', 'international', '1 sandwich', 180, 370, 24, 34, 15, 'non_vegetarian'],
  ['f42', 'Apple', 'international', '1 medium', 180, 95, 0.5, 25, 0.3, 'vegan'],
  ['f43', 'Orange', 'international', '1 medium', 130, 60, 1, 15, 0.2, 'vegan'],
  ['f44', 'Mixed berries', 'international', '1 cup (150 g)', 150, 85, 1, 20, 0.5, 'vegan'],
  ['f45', 'Peanut butter', 'international', '1 tbsp (16 g)', 16, 95, 4, 3, 8, 'vegan'],
  ['f46', 'Milk (toned)', 'indian', '1 glass (250 ml)', 250, 145, 8, 12, 7.5, 'vegetarian'],
  ['f47', 'Protein bar', 'international', '1 bar (60 g)', 60, 220, 20, 22, 7, 'vegetarian'],
  ['f48', 'Hummus with carrot sticks', 'international', '1/4 cup + 1 carrot', 120, 170, 6, 18, 9, 'vegan'],
  ['f49', 'Salmon fillet', 'international', '120 g', 120, 250, 25, 0, 16, 'non_vegetarian'],
  ['f50', 'Quinoa', 'international', '1 cup cooked (185 g)', 185, 220, 8, 39, 3.5, 'vegan'],
  ['f51', 'Overnight oats with fruit', 'international', '1 jar (250 g)', 250, 330, 12, 55, 7, 'vegetarian'],
  ['f52', 'Veggie omelette', 'international', '2 eggs', 150, 220, 15, 5, 15, 'eggetarian'],
  ['f53', 'Dark chocolate', 'international', '20 g', 20, 110, 1.5, 9, 8, 'vegetarian'],
  ['f54', 'Coconut water', 'indian', '1 glass (250 ml)', 250, 45, 0.5, 11, 0.5, 'vegan'],
  ['f55', 'Soya chunks curry', 'indian', '1 bowl (200 g)', 200, 250, 22, 18, 9, 'vegan'],
  ['f56', 'Brown bread', 'international', '2 slices', 60, 150, 6, 26, 2, 'vegan'],
  ['f57', 'Corn flakes with milk', 'international', '1 bowl (30 g + 200 ml)', 230, 230, 9, 39, 5, 'vegetarian'],
  ['f58', 'Walnuts', 'international', '30 g', 30, 195, 4.5, 4, 19.5, 'vegan'],
  ['f59', 'Paneer (raw)', 'indian', '100 g', 100, 265, 18, 3, 20, 'vegetarian'],
  ['f60', 'Black coffee', 'international', '1 cup (240 ml)', 240, 2, 0.3, 0, 0, 'vegan'],
]

const foodCategories: Record<string, FoodCategory> = { f01: 'grains', f02: 'eggs_meat_fish', f03: 'meals', f04: 'meals', f05: 'eggs_meat_fish', f06: 'protein', f07: 'meals', f08: 'grains', f09: 'dairy', f10: 'fruits', f11: 'protein', f12: 'vegetables', f13: 'nuts_seeds', f14: 'meals', f15: 'grains', f16: 'grains', f17: 'meals', f18: 'pulses', f19: 'vegetables', f20: 'eggs_meat_fish', f21: 'eggs_meat_fish', f22: 'eggs_meat_fish', f23: 'grains', f24: 'grains', f25: 'dairy', f26: 'dairy', f27: 'meals', f28: 'meals', f29: 'pulses', f30: 'pulses', f31: 'pulses', f32: 'vegetables', f33: 'beverages', f34: 'pulses', f35: 'snacks', f36: 'protein', f37: 'snacks', f38: 'eggs_meat_fish', f39: 'meals', f40: 'meals', f41: 'meals', f42: 'fruits', f43: 'fruits', f44: 'fruits', f45: 'nuts_seeds', f46: 'dairy', f47: 'protein', f48: 'snacks', f49: 'eggs_meat_fish', f50: 'grains', f51: 'grains', f52: 'eggs_meat_fish', f53: 'snacks', f54: 'beverages', f55: 'protein', f56: 'grains', f57: 'grains', f58: 'nuts_seeds', f59: 'dairy', f60: 'beverages' }

export const foods: Food[] = foodSeeds.map(([id, name, cuisine, servingSize, servingGrams, calories, proteinGrams, carbsGrams, fatGrams, diet]) => ({
  id, name, cuisine, category: foodCategories[id], servingSize, servingGrams, calories, proteinGrams, carbsGrams, fatGrams, diet, createdByMemberId: null,
}))

// --- Nutrition targets, profiles, saved meals ---------------------------------

export const nutritionTargets: NutritionTargets[] = [
  { memberId: DEMO_MEMBER, calories: 1800, proteinGrams: 110, carbsGrams: 190, fatGrams: 60, waterMillilitres: 3000, source: 'trainer' },
]

export const fitnessProfiles: FitnessProfile[] = [
  { memberId: DEMO_MEMBER, heightCm: 165, activityLevel: 'moderate', diet: 'eggetarian', goalWeightKg: 65, goalBodyFatPercent: 24, goalWaistCm: 78 },
]

const portion = (foodId: string, servings = 1) => ({ foodId, servings })

/** Starter meal templates (memberId null) plus Ananya's own saved meals. */
export const savedMeals: SavedMeal[] = [
  { id: 'sm01', memberId: null, name: 'South Indian breakfast', meal: 'breakfast', items: [portion('f03'), portion('f33')], createdAt: SEED_TIME },
  { id: 'sm02', memberId: null, name: 'High-protein veg lunch', meal: 'lunch', items: [portion('f08'), portion('f19'), portion('f12')], createdAt: SEED_TIME },
  { id: 'sm03', memberId: null, name: 'Dal, rice and curd', meal: 'lunch', items: [portion('f07'), portion('f25', 0.5)], createdAt: SEED_TIME },
  { id: 'sm04', memberId: null, name: 'Post-workout snack', meal: 'snack', items: [portion('f11'), portion('f10')], createdAt: SEED_TIME },
  { id: 'sm05', memberId: null, name: 'Chicken, rice and salad', meal: 'dinner', items: [portion('f05'), portion('f23'), portion('f12')], createdAt: SEED_TIME },
  { id: 'sm06', memberId: null, name: 'Egg and toast breakfast', meal: 'breakfast', items: [portion('f38'), portion('f42')], createdAt: SEED_TIME },
  { id: 'sm07', memberId: null, name: 'Vegan protein bowl', meal: 'dinner', items: [portion('f36'), portion('f50'), portion('f12')], createdAt: SEED_TIME },
  { id: 'sm08', memberId: DEMO_MEMBER, name: 'My usual oats', meal: 'breakfast', items: [portion('f01'), portion('f10'), portion('f13', 0.5)], createdAt: '2026-11-04T08:00:00+05:30' },
  { id: 'sm09', memberId: DEMO_MEMBER, name: 'Gym day dinner', meal: 'dinner', items: [portion('f05'), portion('f12'), portion('f08', 0.5)], createdAt: '2026-11-10T20:00:00+05:30' },
]

// --- Nutrition and water logs (last 14 days, today partly logged) ---------------

const DAILY_MENUS: [MealType, string, number][][] = [
  [['breakfast', 'f01', 1], ['snack', 'f10', 1], ['lunch', 'f07', 1], ['snack', 'f11', 1], ['dinner', 'f05', 1], ['dinner', 'f12', 1]],
  [['breakfast', 'f03', 1], ['snack', 'f09', 1], ['lunch', 'f08', 1], ['lunch', 'f06', 1], ['dinner', 'f22', 1], ['dinner', 'f12', 1]],
  [['breakfast', 'f02', 1], ['breakfast', 'f08', 0.5], ['lunch', 'f14', 1], ['snack', 'f13', 1], ['dinner', 'f05', 1], ['dinner', 'f32', 1]],
  [['breakfast', 'f15', 1], ['snack', 'f33', 1], ['lunch', 'f18', 1], ['lunch', 'f08', 1], ['snack', 'f29', 1], ['dinner', 'f19', 1], ['dinner', 'f08', 0.5]],
]

export const nutritionLog: NutritionLogEntry[] = []
export const waterLog: WaterLogEntry[] = []

for (let offset = -13; offset <= 0; offset++) {
  const date = addDays(MOCK_TODAY, offset)
  const menu = DAILY_MENUS[(offset + 13) % DAILY_MENUS.length]
  // Today (6 pm): breakfast, lunch and the afternoon snack are logged; dinner is still to come.
  const entries = offset === 0 ? menu.filter(([meal]) => meal !== 'dinner') : menu
  entries.forEach(([meal, foodId, servings], index) => {
    const hour = { breakfast: '08', lunch: '13', snack: '16', dinner: '20' }[meal]
    nutritionLog.push({ id: `nl-${date}-${index}`, memberId: DEMO_MEMBER, date, meal, foodId, servings, loggedAt: `${date}T${hour}:15:00+05:30`, plannedItemId: null })
  })
  const glasses = offset === 0 ? 5 : 9 + ((offset + 13) % 4)
  for (let glass = 0; glass < glasses; glass++) {
    waterLog.push({ id: `wa-${date}-${glass}`, memberId: DEMO_MEMBER, date, millilitres: 250 })
  }
}

/** Ananya planned tonight and tomorrow (planned meals are not counted as eaten). */
export const plannedMeals: PlannedMeal[] = [
  { id: 'pm01', memberId: DEMO_MEMBER, date: addDays(MOCK_TODAY, 1), meal: 'breakfast', name: 'My usual oats', source: 'member',
    items: [{ id: 'pi01', foodId: 'f01', servings: 1 }, { id: 'pi02', foodId: 'f10', servings: 1 }] },
  { id: 'pm02', memberId: DEMO_MEMBER, date: addDays(MOCK_TODAY, 1), meal: 'lunch', name: 'High-protein veg lunch', source: 'member',
    items: [{ id: 'pi03', foodId: 'f08', servings: 1 }, { id: 'pi04', foodId: 'f19', servings: 1 }, { id: 'pi05', foodId: 'f12', servings: 1 }] },
  { id: 'pm03', memberId: DEMO_MEMBER, date: MOCK_TODAY, meal: 'dinner', name: 'Gym day dinner', source: 'member',
    items: [{ id: 'pi06', foodId: 'f05', servings: 1 }, { id: 'pi07', foodId: 'f12', servings: 1 }, { id: 'pi08', foodId: 'f08', servings: 0.5 }] },
]

// --- Body measurements (monthly measurements plus weekly weigh-ins) -----------

const monthly: [string, number, number, number, number, number, number, number][] = [
  ['2026-03-02', 78.4, 32.1, 92, 98, 104, 31, 60],
  ['2026-04-02', 77.1, 31.4, 90.5, 97.5, 103, 30.5, 59.5],
  ['2026-05-02', 76.0, 30.6, 89, 97, 102, 30.5, 59],
  ['2026-06-02', 75.2, 30.0, 88, 96.5, 101.5, 30, 58.5],
  ['2026-07-02', 74.6, 29.3, 87, 96, 101, 30, 58],
  ['2026-08-02', 73.5, 28.6, 85.5, 95.5, 100, 29.5, 57.5],
  ['2026-09-02', 72.4, 27.9, 84.5, 95, 99.5, 29.5, 57],
  ['2026-10-02', 71.6, 27.3, 83.5, 94.5, 99, 29, 56.5],
  ['2026-11-02', 70.9, 26.9, 82.5, 94, 98.5, 29, 56],
  ['2026-12-02', 70.2, 26.5, 82, 94, 98, 29, 56],
]

const weighIn = (id: string, measuredOn: string, weightKg: number): BodyMeasurement => ({
  id, memberId: DEMO_MEMBER, measuredOn, weightKg, bodyFatPercent: null, waistCm: null, chestCm: null, hipsCm: null, armCm: null, thighCm: null, shouldersCm: null,
})

export const bodyMeasurements: BodyMeasurement[] = [
  ...monthly.map(([measuredOn, weightKg, bodyFatPercent, waistCm, chestCm, hipsCm, armCm, thighCm], index) => ({
    id: `bm${String(index + 1).padStart(2, '0')}`, memberId: DEMO_MEMBER, measuredOn, weightKg, bodyFatPercent, waistCm, chestCm, hipsCm, armCm, thighCm, shouldersCm: null,
  })),
  weighIn('bm11', '2026-11-09', 70.7),
  weighIn('bm12', '2026-11-16', 70.6),
  weighIn('bm13', '2026-11-23', 70.4),
  weighIn('bm14', '2026-12-09', 69.9),
]

// --- Nutrition templates and assignments ---------------------------------------

export const nutritionTemplates: NutritionTemplate[] = [
  { id: 'nt01', name: 'Fat loss — 1,800 kcal (veg)', description: 'High-protein vegetarian plan with a moderate deficit.', calories: 1800, proteinGrams: 110, carbsGrams: 190, fatGrams: 60, createdAt: SEED_TIME,
    meals: [
      { meal: 'breakfast', description: 'Oats with milk and a banana', items: [portion('f01'), portion('f10')] },
      { meal: 'lunch', description: 'Dal, 2 chapati, salad', items: [portion('f07', 0.75), portion('f08'), portion('f12')] },
      { meal: 'snack', description: 'Greek yogurt and a whey shake', items: [portion('f09'), portion('f11')] },
      { meal: 'dinner', description: 'Paneer tikka with vegetables and a chapati', items: [portion('f06', 0.75), portion('f32'), portion('f08', 0.5)] },
    ] },
  { id: 'nt02', name: 'Muscle gain — 2,800 kcal', description: 'Surplus plan for lean muscle gain with 160 g protein.', calories: 2800, proteinGrams: 160, carbsGrams: 340, fatGrams: 85, createdAt: SEED_TIME,
    meals: [
      { meal: 'breakfast', description: '4 eggs, 2 chapati, banana, milk', items: [portion('f02', 2), portion('f08'), portion('f10'), portion('f46')] },
      { meal: 'lunch', description: 'Chicken, rice, dal, curd', items: [portion('f20'), portion('f23', 1.5), portion('f31'), portion('f25')] },
      { meal: 'snack', description: 'Whey shake, almonds and a banana', items: [portion('f11'), portion('f13'), portion('f10')] },
      { meal: 'dinner', description: 'Rajma chawal with salad and curd', items: [portion('f14'), portion('f12'), portion('f25')] },
    ] },
  { id: 'nt03', name: 'Maintenance — 2,200 kcal', description: 'Balanced everyday eating for general fitness.', calories: 2200, proteinGrams: 120, carbsGrams: 260, fatGrams: 70, createdAt: SEED_TIME,
    meals: [
      { meal: 'breakfast', description: 'Idli with sambar', items: [portion('f03')] },
      { meal: 'lunch', description: 'Rice, dal, sabzi, curd, 2 chapati', items: [portion('f07'), portion('f32'), portion('f25'), portion('f08')] },
      { meal: 'snack', description: 'Fruit, nuts and Greek yogurt', items: [portion('f42'), portion('f13'), portion('f09')] },
      { meal: 'dinner', description: 'Chapati with chicken or paneer curry', items: [portion('f08'), portion('f20')] },
    ] },
  { id: 'nt04', name: 'Plant-based — 2,000 kcal (vegan)', description: 'Vegan everyday plan built on dal, soya, tofu and whole grains.', calories: 2000, proteinGrams: 100, carbsGrams: 250, fatGrams: 60, createdAt: SEED_TIME,
    meals: [
      { meal: 'breakfast', description: 'Besan chilla and a banana', items: [portion('f30'), portion('f10')] },
      { meal: 'lunch', description: 'Soya chunks curry, rice and salad', items: [portion('f55'), portion('f23', 1.5), portion('f12')] },
      { meal: 'snack', description: 'Roasted chana, almonds and an apple', items: [portion('f34'), portion('f13'), portion('f42')] },
      { meal: 'dinner', description: 'Tofu bhurji, 2 chapati and sabzi', items: [portion('f36'), portion('f08'), portion('f32')] },
    ] },
  { id: 'nt05', name: 'Active day — 2,400 kcal (egg)', description: 'Higher-protein eggetarian plan for training days.', calories: 2400, proteinGrams: 140, carbsGrams: 280, fatGrams: 75, createdAt: SEED_TIME,
    meals: [
      { meal: 'breakfast', description: 'Veggie omelette, peanut-butter toast, milk', items: [portion('f52'), portion('f37'), portion('f46')] },
      { meal: 'lunch', description: 'Chole, rice and curd', items: [portion('f18'), portion('f23', 1.5), portion('f25')] },
      { meal: 'snack', description: 'Whey shake, banana and almonds', items: [portion('f11'), portion('f10'), portion('f13')] },
      { meal: 'dinner', description: 'Egg bhurji, 2 chapati and sabzi', items: [portion('f22'), portion('f08'), portion('f32')] },
    ] },
]

export const templateAssignments: TemplateAssignment[] = [
  { id: 'ta01', memberId: 'm01', kind: 'nutrition', templateId: 'nt01', trainerId: 't01', assignedAt: '2026-09-02T11:00:00+05:30' },
  { id: 'ta02', memberId: 'm02', kind: 'workout', templateId: 'wt02', trainerId: 't02', assignedAt: '2026-02-01T11:00:00+05:30' },
  { id: 'ta03', memberId: 'm02', kind: 'nutrition', templateId: 'nt02', trainerId: 't02', assignedAt: '2026-02-01T11:05:00+05:30' },
  { id: 'ta04', memberId: 'm05', kind: 'workout', templateId: 'wt03', trainerId: 't04', assignedAt: '2026-11-16T18:00:00+05:30' },
  { id: 'ta05', memberId: 'm10', kind: 'workout', templateId: 'wt01', trainerId: 't02', assignedAt: '2026-11-29T18:30:00+05:30' },
  { id: 'ta06', memberId: 'm03', kind: 'nutrition', templateId: 'nt03', trainerId: 't01', assignedAt: '2026-12-01T10:00:00+05:30' },
]

export const assistantConversations: AssistantConversation[] = []
