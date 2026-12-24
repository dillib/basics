# Goals, and the agents that work on them

**North star:** the world's leading AI tutoring platform for the next 25 years, AI-native (see [VISION.md](VISION.md)).

Four goals tell us if we're getting there. AI agents measure them, find problems and propose fixes. Pranav decides what changes for learners. Live numbers: Admin > Goals. Definitions in code: `shared/goals.ts`.

| Goal | What is counted | Agent | First weekly target |
| --- | --- | --- | --- |
| **Best at teaching** (the main one) | Signed-in learners who answered a real question right 7+ days after learning the idea | Goals agent proposes rewrites of the lessons people answer worst on | 5 |
| **First choice** | Signed-in learners active this week and before it | Goals agent proposes one small change | 10 |
| **Easy to find** | Lesson visits from search engines and AI assistants | Trending and weekly refresh agents | 100 |
| **Trusted** | Public lessons a reader marked inaccurate or outdated, current version | Self-heal agent, nightly | 0 |

The first targets are starting guesses, because we had no baseline when they were set (Dec 2026). After the first week each "more is better" target is last week's number plus 10%, never below the first target.

## The weekly loop

1. **Measure.** Once a week the goals agent saves the four numbers.
2. **Diagnose.** It finds public lessons with at least 10 answers on the current version and fewer than 60% right.
3. **Propose.** At most 3 proposals a week: lesson rewrites, plus one idea for the first goal that is behind.
4. **Approve.** Pranav approves or dismisses in Admin > Goals. Nothing changes before that.
5. **Do.** Approved rewrites run that night, 2 a night at most, through the same fact check and safety check as a new lesson. Approved ideas wait to be built through the Software Factory.
6. **Learn.** Admin shows the share of right answers before and after each rewrite.

## What agents may do alone

- **Alone:** measure, propose, and fix lessons through the existing self-heal, trending and refresh jobs, within their limits.
- **Only with approval:** anything the goals agent proposes.
- **Never:** prices, payments, sign-in, learner data, or sending more email.

## Limits and off switches

- `GOALS_AGENT=off` stops the goals agent. `GOALS_MAX_REWRITES` caps rewrites per night.
- `LEARNER_MEMORY=off` stops one-week checks and learner memory.
- `PINTEREST_FEED=off` stops new worksheets reaching Pinterest (`server/pins.ts`). It uses no AI.
- All agents stop at the daily AI budget (`AI_DAILY_BUDGET_USD`).

## Next, in order

1. **Now:** learner memory, one-week checks, the goals agent and a backup AI model.
2. **Then:** a memory for children, only after a parent-permission step is designed and approved. Until then the kids' tutor keeps its history on the child's own device.
3. **Later:** Pro, when the "best at teaching" number shows the product works.
4. **After that:** human tutors who can see what a learner knows and add the personal touch, first by invitation, then open to anyone who passes checks, with tutors earning money.
