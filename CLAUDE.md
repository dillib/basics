# CLAUDE.md

Guidance for Claude working in this repo. The same Software Factory rules are in AGENTS.md for other agents.

## Software Factory

How changes to BasicsTutor get built, reviewed, shipped and measured. Plain rules, kept small on purpose.

### Who does what

- **Muse orchestrates.** Muse picks the next tasks from the metrics queue, hands them out, verifies results live, and keeps the factory log.
- **Claude builds.** Claude writes the code, the tests and the PR description.
- **A different model family reviews every PR.** No model grades its own work. The reviewer must not be from the same family as the builder.
- **Pranav approves.** Pranav is the only person who can approve high risk changes and any customer-facing merge.

### Risk tiers

**Low risk** (fast track): SEO, content, lesson copy, docs, worksheets, sitemap/robots/llms files, internal links, structured data.
- Tests must pass (`npx vitest run`; `npx tsc --noEmit` error count must not go up).
- Cross-family review with the checklist below.
- Then it can go to Pranav for a quick yes. Still no unattended auto-merge if customers will see it.

**High risk** (slow track): auth, billing, Stripe, database migrations, pricing, signup, secrets, anything that touches money or accounts.
- Everything in low risk, plus:
- A **blind, read-only audit** by a second model family. The auditor gets the diff and the code, not the builder's explanation, and cannot change anything.
- **Pranav's explicit approval** on the exact diff before merge. No exceptions.

If unsure which tier a change is, treat it as high risk.

### Metrics queue

The factory picks work from these numbers, not from guesses. Record before and after for every PR that targets one.

| Metric | Where it comes from |
| --- | --- |
| Pages indexed (Search Console) | Search Console > Pages |
| Soft 404 validation status | Search Console > Pages > Soft 404 > Validate fix |
| Cloudflare cache HIT on public pages | `cf-cache-status` header on lesson, hub and home pages |
| Traffic, signups, Pro upgrades | Search Console clicks/impressions, app analytics, Stripe |
| Quiz errors | Server logs and error reports for quiz load and generation |

### Cadence and limits

- **One cycle per week, 5 to 10 PRs at most.** Fewer, finished, verified PRs beat many open ones.
- **No unattended auto-merge of customer-facing changes.** A person approves every merge that customers can see.
- After every deploy, verify live (pages, headers, metrics) and write down the real numbers.
- Never put secrets in code, PRs, logs or chat.

### Reviewer checklist

The reviewer answers each line in the PR review:

- [ ] **Tests:** do the tests pass, and do new changes have tests? Did the type error count go up?
- [ ] **SEO/AEO impact:** could this change canonicals, robots, sitemap, noindex, redirects, page content crawlers see, structured data, llms/markdown output or caching? Is the effect good?
- [ ] **Auth/billing risk:** does it touch login, sessions, Stripe, pricing, signup, the database schema or secrets? If yes, it is high risk.
- [ ] **Rollback:** is there a clear way to undo it (revert commit, env flag, Admin toggle)? Is it written in the PR?

### Factory log format

Add one entry per cycle (in the project log, newest first):

```
Cycle: <number> (<start date> to <end date>)
Shipped: <PR links, one line each, with tier>
Tests: <passing count before> -> <after>; tsc errors <before> -> <after>
Metric: <name> before <value> -> after <value> (measured <date>)
Mistakes: <what went wrong and the rule we added so it doesn't repeat>
```
