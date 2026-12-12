# Mobile and PWA optimization

Branch `forma-redesign`, not committed or deployed. The FORMA visual identity, features, backend
and desktop layouts are unchanged. No dependencies were added.

## What changed

### Viewport and app shell

- **Viewport** (`index.html`): `width=device-width, initial-scale=1, viewport-fit=cover,
  interactive-widget=resizes-content`.
  - `viewport-fit=cover` lets the app use the whole screen, including under a notch.
  - `interactive-widget` makes Android Chrome shrink the layout when the keyboard opens, so the
    focused field and the form buttons stay visible.
  - In a normal browser tab, pinch zoom stays available for people who need it.
  - **Installed app only:** zoom is locked; see "Installed app zoom lock" below.
- **Unintended zoom** (`src/index.css`):
  - `touch-action: manipulation` on links, buttons, fields, labels and tabs removes double-tap
    zoom on controls. Pinch zoom still works everywhere.
  - On touch devices (`pointer: coarse`), every input, select and textarea uses 16px text, so iOS
    no longer zooms in when a field gets focus. Desktop fields keep their 14px size.
- **Safe areas:**
  - The owner and member headers grow by the status-bar inset (`env(safe-area-inset-top)`)
    instead of squeezing their content.
  - Main content, the tab bar, toasts and the update prompt all add the home-indicator inset at
    the bottom.
  - In landscape, the body is padded by the left and right insets, so content stays clear of the
    notch.
- **Viewport height:** full-height layouts already used `dvh`. Phone sheets use `92dvh`.
- **Installed app** (`@media (display-mode: standalone)`): the page edge no longer rubber-bands.
  The `html` element carries the app background colour, so any over-scroll shows the app colour,
  not white.
- **Tap behaviour:**
  - There is no grey tap flash; buttons give their own pressed feedback.
  - Navigation, buttons and tabs cannot be text-selected by accident and do not show the iOS
    long-press callout. Normal text can still be selected.
- **Scroll lock:** while a dialog or sheet is open, the page behind it does not scroll. This is
  one CSS rule, `html:has(dialog[open]:modal)`.

### Navigation

- **Phone tab bar:**
  - The last tab used to run off the screen at 320px. Each tab now takes an equal share of the
    bar, the active tab is wider, and a long label ("Membership") is truncated rather than
    overflowing.
  - The whole cell is the tap target, 48px tall.
- **Content clearance:** main content leaves `7.5rem` plus the home-indicator inset below it, so
  nothing ends up hidden behind the bar.
- **Toasts and update prompt:** both now sit above the tab bar instead of on top of it.
- **Logo:** the header logo link and the notification bell are at least 44px on touch screens.
- **Larger screens:** tablet (768px and up) and desktop navigation is unchanged.

### Touch and interaction

- **Buttons on touch screens** (`pointer-coarse:`):
  - Small and medium buttons and icon buttons are 44px.
  - Tabs are 44px tall, and the kg/lb toggle is 44x44.
  - The "remove member" control on Programs has a larger hit area.
  - Bare checkboxes (row selection) are 22px.
  - Mouse users keep the compact desktop sizes.
- **Tab strips:** they scroll sideways with `overscroll-x-contain` and no visible scrollbar, so a
  swipe on them never drags the page.
- **Dialogs and drawers:**
  - On phones (under 640px), `Dialog` becomes a bottom sheet that rises from the bottom edge.
  - Its action buttons are pinned at the bottom of the sheet, above the home indicator, and share
    the width.
  - Right-hand `Drawer` panels (forms, details) also become bottom sheets on phones.
  - Native `<dialog>` still moves focus inside, returns it afterwards, closes with Escape and
    makes the page behind it inert.
- **Hover:** nothing depends on hover. Every hover style also has a tap or focus state.
- **Reduced motion:** the sheet animation uses `motion-safe:`, and the existing global rule turns
  off all motion when the system asks for it.
- **Headings:** the large page headings scale with screen width (`clamp()`), so they no longer
  crowd 320px phones.

### PWA

- **Manifest:** checked and unchanged. It has `display: standalone`, `id`, `start_url` and
  `scope` set to `/`, the FORMA name, dark theme and background colours, and 64, 192 and 512px
  icons plus a maskable icon.
- **Service worker:**
  - It still only precaches the app's own files: 112 files, including fonts.
  - There is no runtime caching, so Supabase responses, sign-in data, payment proofs and fitness
    records are never cached. `npm run check:pwa` enforces this.
- **Updates** (`features/pwa/UpdatePrompt.tsx`):
  - The app never reloads by itself.
  - The "Update available" prompt is now held back on the live workout, the routine editor and
    the payment screen. It appears once the user leaves that screen.

### Installed app zoom lock (added after the first live test on an iPhone)

`src/features/pwa/installed-zoom.ts` runs at start-up. It acts only when the app runs installed:
`display-mode: standalone`, or iOS's `navigator.standalone`. When it does, it:

- adds `minimum-scale=1, maximum-scale=1, user-scalable=no` to the viewport (Android and Chrome
  honour this);
- adds the `installed-app` class to `<html>`, which sets `touch-action: pan-x pan-y` on every
  element. One-finger scrolling, carousels and taps keep working, but pinch and double-tap zoom
  are removed where the browser supports this;
- cancels WebKit's `gesturestart`, `gesturechange` and `gestureend` events, plus any
  `touchmove` that uses two fingers. These listeners are non-passive, so they can block the
  pinch. This covers iOS, which has ignored `user-scalable=no` since iOS 10.

No transforms or artificial scaling are used. A regular browser tab gets none of this, so
accessibility zoom still works there.

**iOS limitations:**
- Apple does not document a way to turn off zoom. The gesture-event approach is the standard,
  widely used workaround, but a future iOS update could change how it behaves.
- iOS accessibility Zoom (Settings, then Accessibility, then Zoom) is a system feature and still
  works. This is intended.
- Fields already use 16px text on touch screens, so iOS does not zoom in when one gets focus.

**Testing:** with iOS standalone mode simulated (`navigator.standalone`), the viewport and
`touch-action: pan-x pan-y` were applied and nothing was clipped. A normal tab was unchanged.
The pinch gesture itself can only be tested on a real iPhone.

## Test results (actual)

**How:** headless Microsoft Edge driven over the Chrome DevTools Protocol by a scratch script. It
used a temporary profile in `%LOCALAPPDATA%\Temp`, outside OneDrive, with phone emulation
(mobile viewport and touch). The Playwright Chromium on this PC (`ms-playwright/chromium-1148`) is
an incomplete install with no `chrome.exe`, so it could not be used.

**What the script checked on each screen:**
- page-level horizontal overflow;
- any element sticking out of the viewport that is not inside a deliberate scroll area;
- form fields under 16px on touch;
- main content that does not clear the tab bar;
- touch targets under 44px.

**Screens (28):**
- portal picker;
- owner: dashboard, members, member profile, payments, receipt, attendance, plans, programs,
  announcements, settings, analytics;
- member: home, membership, card, payments, receipt, attendance, workouts, workout session,
  routine editor, exercises, progress, nutrition, meal plan, water, notifications, profile.

| Run | Result |
| --- | --- |
| Dark: 320x568, 360x800, 390x844, 393x873, 402x874, 412x915 and 430x932 (28 screens each) | **196 of 196 clean.** No overflow, no element outside the viewport, no field under 16px, nothing hidden behind the tab bar |
| Light: 320x568, 390x844 and 430x932 | 84 of 84 clean |
| Dark and light: 768x1024 and 1440x900 (no touch emulation) | No overflow or layout problems. Fields are 14px there by design, because those runs were mouse-driven. |
| Bottom sheet at 390x844 (Record payment) | Rises from the bottom edge, with actions above the home-indicator area |
| `npm run lint` | pass |
| `npx tsc -b` | pass |
| `npm test` | 85 of 85 pass |
| `npm run build` | pass |
| `npm run check:pwa` | pass: 4 icons, 112 precached files, no runtime caching |

**Touch targets still under 44px, left on purpose:**
- names linked inside running text and lists, such as the attendance list and the dashboard
  renewal names, which are standard inline links;
- the on/off switches in member Profile, which are 44px wide and 24px tall, and whose label can
  also be tapped;
- the yellow demo bar at the top, which only appears in the development demo.

The "Unauthorized" badge visible at the bottom left in development screenshots belongs to Vite's
developer tools. It is not part of the app and does not ship in the production build.

## Still to test on physical devices

An emulator cannot prove these. Please check them on a real iPhone and a real Android phone,
installed from the browser ("Add to Home Screen" or "Install app"):

1. **iPhone with a notch or Dynamic Island:**
   - The header clears the status bar.
   - The tab bar clears the home indicator.
   - Rotating to landscape keeps content clear of the notch.
2. **iOS status bar colour:** it is left at the default style. `black-translucent` would show
   white status text, which is invisible in the light theme. Check that it looks acceptable in
   both themes.
3. **Keyboard:** tap fields in Record payment, Add member and the workout logger.
   - The focused field stays visible on both platforms.
   - Android resizes the layout; iOS scrolls the field into view.
4. **Zoom:**
   - Double-tapping buttons does not zoom.
   - Focusing a field does not zoom on iOS.
   - Pinch zoom still works.
5. **Install and update:**
   - The installed app opens full screen (standalone) with the FORMA icon and dark splash colour.
   - After a new deploy, the update prompt appears and waits while a workout is open.
6. **Real screen sizes:** iPhone SE (320pt wide in zoomed display mode), a 6.1" iPhone and a
   large Android phone.
