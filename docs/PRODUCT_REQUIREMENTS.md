# Emerald Gym — Product Requirements

_Version 0.2 · 2026-12-10 · Owner: Emerald Media_

## 1. Vision

Emerald Gym is a premium, white-label gym management and personal fitness application.
One application serves two audiences through two portals:

- **Owner portal** — run the business: members, money, attendance, staff, communication.
- **Member portal** — the member's daily companion: membership, check-ins, training,
  nutrition and progress.

Its architecture and modules are designed to be reused for other Emerald Media client
applications. Branding, locale, currency, timezone, payment methods and feature
availability are configuration, not code changes.

## 2. Users

| User            | Goal                                                         | Primary device        |
| --------------- | ------------------------------------------------------------ | --------------------- |
| Gym owner / manager | See business health at a glance, manage members and payments quickly | Desktop, then tablet |
| Front-desk staff (later) | Check members in, record payments                    | Tablet / desktop      |
| Gym member      | Check membership, log workouts, food and water, track progress | Phone                 |

## 3. Owner portal modules

| Module            | Purpose                                                                    |
| ----------------- | -------------------------------------------------------------------------- |
| Dashboard         | Active members, revenue, check-ins today, expiring memberships, recent payments |
| Members           | Member directory, profiles, status, history                                |
| Membership Plans  | Create and price plans (duration, price, inclusions)                       |
| Payments          | Record and review payments, dues, receipts                                 |
| Attendance        | Check-in log, daily and hourly occupancy                                   |
| Analytics         | Revenue, retention, churn and attendance trends                            |
| Expenses          | Rent, salaries, equipment and utility spending                             |
| Trainers          | Trainer profiles, specialties, assigned members                            |
| Fitness Plans     | Workout and diet templates trainers assign to members                      |
| Announcements     | Notices to all members or segments                                         |
| Automations       | Rules such as renewal reminders and birthday wishes (delivery later)       |
| Settings          | Business profile, branding, locale, currency, payment methods, modules     |

## 4. Member portal modules

| Module                  | Purpose                                                       |
| ----------------------- | ------------------------------------------------------------- |
| Home                    | Today at a glance: membership status, workout, calories, water |
| Membership              | Current plan, validity, renewal                               |
| Digital Membership Card | Card for front-desk identification (QR verification later)    |
| Payments                | Payment history and dues                                      |
| Attendance              | Personal check-in history and streaks                         |
| Workout Planner         | Routines, weekly schedule, gym templates, active workout logger with rest timer, history and records |
| Exercise Library        | Exercises by muscle, category, equipment and difficulty, with steps (no media yet) |
| Nutrition Tracker       | Food diary by meal from an illustrative food database, custom foods, saved and recent meals |
| Calorie Tracker         | Weekly summary, member-set targets, BMR/TDEE estimate (Mifflin–St Jeor) |
| Nutrition Planner       | Weekly plan, illustrative templates, trainer plan, log planned meals once |
| Water Tracker           | Daily water intake against target                             |
| Body Progress           | Weight, measurements, goals, trends, fitness overview, private in-memory photos |
| AI Fitness Assistant    | Chat with predefined demo answers (optional flag); provider interface for later AI |
| Profile                 | Personal details, goals, preferences                          |

## 5. Configuration and white-labelling

- **Brand:** name, tagline, publisher, colours and radius (design tokens).
- **Business:** legal name, contact, address.
- **Locale:** language/region formatting (default `en-IN`).
- **Currency:** any ISO 4217 code (default `INR`). Amounts are stored in minor units.
- **Timezone:** IANA zone (default `Asia/Kolkata`); timestamps display in this zone.
- **Payment methods:** enabled subset of cash, UPI, card, bank transfer, wallet.
- **Feature flags:** modules can be switched off per client and disappear from
  navigation and routing.

## 6. Experience principles

- **Owner:** professional SaaS. Desktop-first, dense but calm, strong hierarchy, efficient tables.
- **Member:** athletic and motivating. Mobile-first, bold numbers, quick daily logging.
- Shared brand identity and tokens; distinct layouts per audience.
- Accessible: keyboard navigation, visible focus, WCAG AA contrast, respects reduced motion.
- Light, dark and system themes.

## 7. Non-functional requirements

- Responsive: phone, tablet, desktop.
- Data access isolated in a service layer so the mock implementation can be replaced by
  Supabase without changing screens.
- No secrets in the frontend.
- Static hosting (Cloudflare Pages); mobile packaging with Capacitor later.

## 8. Phases

| Phase | Scope                                                                     | Status  |
| ----- | ------------------------------------------------------------------------- | ------- |
| 1     | Tooling, theme, brand config, app shell                                   | Done    |
| 2     | PRD, routing, two portals, config, mock data + services, UI kit, placeholders | Done    |
| 3     | Owner core: members, plans, payments, attendance                          | Done (frontend, mock data) |
| 4     | Member core: membership, card, workouts, nutrition, progress, assistant demo | Done (frontend, mock data) |
| 5     | Supabase (auth, database, row-level security), real roles — see `BACKEND_REQUIREMENTS.md` | Next |
| 6     | Analytics, automations, notifications, AI assistant, QR verification, payments gateway | Planned |
| 7     | Deployment (Cloudflare Pages), mobile packaging (Capacitor)               | Planned |

## 9. Out of scope for Phase 2

Real authentication, Supabase, payment processing, AI API calls, WhatsApp or push
delivery, production QR verification, complete feature interfaces.
