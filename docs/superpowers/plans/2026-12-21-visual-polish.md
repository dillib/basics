# Visual polish implementation plan

**Goal:** build docs/superpowers/specs/2026-12-21-visual-polish-design.md.
**Architecture:** pure step logic in `shared/visual-steps.ts` (tested), one player in `ConceptVisual`, scenes are plain functions of `step`. Pages reuse one `TopicCard`.
**Constraints:** docs/DESIGN.md tokens only; transform and opacity only; no new dependencies; vitest stays green; tsc errors stay at or under 59.

- [ ] 1. `shared/visual-steps.ts`: `sceneStepCount`, `stepMs`, `cycleState`, `timelineGaps`; optional `effect` on cycle scenes and in the generator prompt. Test: `server/__tests__/visual-steps.test.ts`.
- [ ] 2. Player and the seven scenes. Lower the token baseline.
- [ ] 3. Lesson page layout, contents, phone overflow.
- [ ] 4. Header menu, page hero, home page, `TopicCard`.
- [ ] 5. Topic library rows. Test: `groupByField` in `server/__tests__/topic-groups.test.ts`.
- [ ] 6. Check in a browser: phone 375/390, 1024, 1440, light, dark, reduced motion; every lesson link present on /topics; no sideways scroll.

**Review focus:** scenes with one point on one side; six long labels; dates that aren't years; replay and back in the particle scene; a field with three or fewer lessons (no "Show all").
