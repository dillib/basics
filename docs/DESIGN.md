# BasicsTutor design

The one design source for the app. If a screen and this file disagree, this file wins, and the screen gets fixed in the shared component, not on its own.

**The rule:** write it once, use it everywhere. Every colour, size, corner and gap comes from a token. One Button, one Card, one Row, one meta line. One filled button per screen.

## Brand

- Paper (cream) and Ink (navy). Light mode is Ink on Paper, dark mode is Paper on Ink.
- Gold is the Point: the accent in dark mode, and a highlight used sparingly in light mode.
- Titles in Fraunces, everything else in Jost. JetBrains Mono only for code and keys.

## Tokens

All tokens live in `client/src/index.css` (values for light and dark) and are mapped to Tailwind names in `tailwind.config.ts`. Never write a raw Tailwind palette colour (`green-600`, `amber-500`…) or a one-off pixel size (`text-[11px]`) in `client/src`. A test (`server/__tests__/design-tokens.test.ts`) fails the build if a file adds one.

### Colour

| Use | Tailwind name |
| --- | --- |
| Page | `bg-background`, `text-foreground` |
| Quiet text | `text-muted-foreground` |
| Surfaces | `bg-card`, `border-card-border`, `bg-muted` |
| The filled button, focus, active state | `primary` (Ink in light, Gold-on-Ink in dark) |
| Readable gold text | `text-brand-accent-text` |
| Right answer, done | `success` |
| Wrong answer, error | `destructive` |
| Heads-up | `warning` |
| Learner age (Kids, Teens, Adults) | `level-kid`, `level-teen`, `level-adult`, only as the small age dot |

No other hues. No gradients on text or buttons, no glow, no dot or star backgrounds. The one exception is the home page galaxy, because it does a job: each gold star is a lesson and lights up as you search. It never draws behind text. Meaning is never carried by colour alone: a right answer also gets a tick and the word.

### Type

Use only these steps: `text-xs` 12, `text-sm` 14, `text-base` 16, `text-lg` 18 (lesson body), `text-xl` 20, `text-3xl` 30, `text-5xl` 48. Phones step the big sizes down one rung (`text-3xl sm:text-5xl`).

- Page title: `font-display`, regular weight, balanced wrapping.
- Section title: `text-xl font-semibold`, Jost. On marketing pages (home, The Method): `heading-section`, Fraunces.
- Sentence case everywhere: "Test your understanding", not "Test Your Understanding". No all-caps labels.

### Spacing

Steps of 4 px: 4, 8, 12, 16, 24, 32, 48, 80 (`1 2 3 4 6 8 12 20` in Tailwind). Sections inside a page are `mt-12` apart. Card padding is `p-6` (`p-4` on phones).

### Corners

- `rounded-control` (10 px): buttons, inputs, quiz options.
- `rounded-card` (16 px): cards and panels.
- `rounded-full`: small chips, dots and avatars only.

### Motion

Only `transform` and `opacity`. Press 100–150 ms, hover 200 ms, reveals 300 ms. Everything honours `prefers-reduced-motion`.

## Components

Build from these. Don't make a one-off version.

- **Button** (`ui/button.tsx`): `default` (filled, one per screen), `outline`, `ghost`, `secondary`. Gives way on press (scale 0.98) and shows a 2 px focus ring. Pass `loading` while its request runs: the spinner shows inside the button, the label stays and the button is disabled. Phone tap targets are at least 44 px (`size="lg"` or `h-11`).
- **Card** (`ui/card.tsx`): solid surface, 1 px edge, no glow. For rich content only.
- **Row** (`ui/row.tsx`): short items in one surface split by hairlines (contents list, sources, settings). Use instead of a stack of small cards.
- **MetaLine** (`ui/meta-line.tsx`): plain facts in one line, "Free · Beginner · 20 min". Use instead of a pile of pill badges.
- **TopicCard** (`TopicCard.tsx`): the one lesson card. **TopicShelf** (`TopicShelf.tsx`): a subject row in the library; lessons past the first three stay in the page as links.
- **Worksheet pictures** (`WorksheetArt.tsx`) and **maths text** (`MathText.tsx`): drawn from the problem's data. Lines use the text colour, shading uses gold, and both must read in black and white print.
- **Basics cards** (`BasicsCard.tsx`): our own creatures, drawn from the worksheet's slug. The one place the learner-age colours and `success` may fill a picture. A gold frame means all 10 right and nothing else. Names, looks and facts are ours; never copy another card game. A creature grows by adding to the same drawing (bigger, then spikes, then wings and crown), so it stays recognisable. Growing is the one reveal allowed to take about a second.
- **Concept visuals** (`visuals/`): scenes are plain functions of a step (timing in `shared/visual-steps.ts`). Gold marks the point to look at now and nothing else. Steps not reached yet are dimmed, never hidden. A scene plays once and holds. Reduced motion starts on the finished picture. Never show an effect the scene's data doesn't state.

## Every state, every screen

- **Pressed** within 100 ms, then **working** (spinner in the control), then **done** or an inline **error** with a way to try again.
- **Loading:** a skeleton in the shape of the real content. Never a spinner on a blank page.
- **Empty and not found:** say why in one line and give the next step (search, related lessons, create). Never a dead end with only "Go back".
- **Disabled:** 50 % opacity, and say why near it when it isn't obvious.
- **Hover:** colour change only. **Focus:** 2 px ring in `ring`.
- **Light and dark:** check both. **Phone (375) and wide (1440):** check both, scrolled half way too. Nothing scrolls sideways.

## Layout

- Wide screens use the space: lessons are a reading column (max 768 px) plus a sticky contents list; hubs use 3 columns.
- Phones: one column, main action within thumb reach, inputs at least 16 px so the page doesn't zoom.

## Lessons

Every lesson renders through one template: `/topic/:slug` → `client/src/pages/TopicPage.tsx` → `client/src/components/TopicLearningPage.tsx` (with `Quiz.tsx`). Change the look there, once. Never edit lessons one by one; per-lesson content fixes are a separate data job.
