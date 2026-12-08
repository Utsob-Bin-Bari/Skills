---
name: ticket-batch
description: Run a batch of Jira tickets end to end in a monorepo with parallel agents — intake and clarifying questions, Opus planners per dependency chain, Sonnet implementers in parallel streams on disjoint files, Opus review of every task, own verification, one commit per ticket in the "Included Work" format with layer labels, develop sync, push and PR. Use for "/ticket-batch PROJ-1 PROJ-2 …", "do these tickets", "pick up PROJ-x, PROJ-y together".
metadata:
  author: Utsob
  version: 1.0.0
  category: workflow
  tags: [jira, multi-agent, tdd, review, commits, pr]
---

# /ticket-batch `<TICKET> [<TICKET> …]` [push] [base=<branch>] [branch=<name>]

Invoking this skill authorises **one commit per ticket** on the work branch. Push and PR still need a yes at the end (gate 3) unless the invocation says `push`. Never merge, never delete branches, no Claude attribution in commits or PRs.

## 0. Setup (once, before anything else)

```bash
export PATH="$HOME/.nvm/versions/node/v25.5.0/bin:/opt/homebrew/bin:/usr/local/bin:$HOME/.bun/bin:$HOME/.local/bin:$PATH"
rtk --version && graphify --version          # stop and ask if either is missing
graphify update .                            # background; a graph older than the newest commit lies
open -a Docker; docker start content-postgres content-redis content-market-redis   # DB suites need them
```

## 1. Intake — read before asking

- Read each ticket (Atlassian MCP, cloudId via `getAccessibleAtlassianResources`), its comments newest first, and **search the project for sibling tickets** (same summary in BE / web FE / admin FE / mobile). Jira here is read-only: never try to comment or transition; draft text for the user instead.
- Map each ticket's code path with Explore agents (≤3, in parallel) — never assume an endpoint or field exists.
- Ask **all** clarifying questions in **one** AskUserQuestion round, in plain language with the context each needs: product decisions, conflicts with ADRs / CLAUDE.md rules, branch-or-worktree and base branch (default: new branch from `develop`), anything legal/compliance. Never offer to bypass compliance — offer the lawful route.

## 2. Plan — Opus, in parallel

- One **planner per dependency chain** (not per ticket): `Agent(subagent_type: "general-purpose", model: "opus")`. Give it a shared brief file in the scratchpad (decisions, verified infra with file:line, commit format) and ask for a plan file in the scratchpad: ordered tasks (each ≤ ~100 implementer tool calls), failing tests first with paths, exact scoped commands, release notes, risks, the shared files other chains also touch.
- Never write plan files into `docs/`.

## 3. Build — Sonnet, parallel streams on disjoint files

- `Agent(subagent_type: "ccr-tdd", model: "sonnet")`, one task (or two small adjacent tasks) each. Every brief: plan path + task id, binding decisions, a **PARALLEL WORK WARNING** naming the other streams' paths ("touch, format and lint only your files; never revert, stash, checkout or switch branches; work only in the main checkout"), the exact test/typecheck/lint commands.
- **Run streams in parallel only when their files are disjoint.** Shared files (table-count pins, masking catalogues, env registries, generated docs, locale JSON, AGENTS.md) → sequence the tasks or use targeted edits.
- **Never build against an assumed endpoint shape:** a client, relay or console task starts only after the endpoint it calls is implemented **and reviewed**.
- Start the next independent task while the current one is in review.
- Put in every implementer brief what reviews keep catching: double-submit / stale-async guards on forms (await the request inside the guard), one message at a time, component wiring tests (not only helper tests), focus rings and accessible names, release a guard in `finally`, no raw identifiers in logs, all 8 locales with the right register (formal de/nl/fr/pt/bn, informal es/it).

## 4. Review — Opus, every task

- `Agent(subagent_type: "ccr-code-review", model: "opus")` with the exact file list, the plan task, the ticket's acceptance criteria and the deviations the implementer reported. Ask for Critical/Important with file:line + fix, then ≤3 minor.
- Fixes go back to **the same implementer** via SendMessage. A Critical/Important fix gets a scoped re-review by the same reviewer; minors don't. Take cheap minors that are real (UX, security hardening, a11y); skip cosmetic ones.

## 5. Verify yourself, then commit per ticket

- Run the scoped tests, typecheck and lint for the ticket's packages yourself before committing (numbers, not claims). DB suites: `node scripts/ci/run-integration.mjs <selection-file>` (apps/api-relative spec paths).
- **Also run every test folder whose pins the change can move** — table-count pins (`pg-ownership.spec.ts`), route inventories, masking catalogues, lock-detection specs. Each missed one costs a ~15-minute failed pre-push.
- Hold a multi-task ticket uncommitted until all its tasks are reviewed. Commit a backend contract before the clients that use it.
- Stage by path. For a shared file holding another ticket's hunks, stage only yours: build a patch and `git apply --cached [--unidiff-zero]`. Check `git diff --cached --stat` before every commit.
- Message format (commitlint-checked: `git log -1 --format=%B | bunx commitlint`):

```
<type>(<scope>): <description>

<2–5 line plain description>

Included Work:
* PROJ-123 [Backend|FE|Mobile|Full stack] : short 5-6 word description
```

One bullet per ticket (several bullets for one ticket's sub-issues are fine). `[Full stack]` when the commit spans layers. A fix for something broken on develop gets its own commit with `* develop [<layer>] : …`. Reword unpushed commits with `git commit-tree` + `update-ref` (trees unchanged), never a rebase over a dirty tree.

## 6. Sync with develop, push, PR (gate 3: ask unless the invocation said `push`)

- `git fetch origin develop` and trial-merge first: `git merge-tree --write-tree --name-only HEAD origin/develop`. Resolve conflicts on the branch (merge if already pushed, rebase only if not); regenerate generated files (`bun run docs:generate`, `UPDATE_ROUTE_PERMISSIONS=1 bunx vitest run test/compat/route-permissions-audit.spec.ts`) instead of hand-merging them. Watch for "identical" lines both sides changed for different reasons (a table count both bumped by 1 means +2).
- If other agents still hold uncommitted work in the main checkout, do the sync in a worktree **outside the repo folder** (`git worktree add ../<repo>-sync <branch>`, `bun install --frozen-lockfile` there) — inside `.claude/worktrees/` oxlint ignores every file and the pre-push lint pins fail.
- Before pushing: `bun run test:guards`, `bun run docs:check`, `bun run typecheck`, `bun run lint`. A failure in files the branch never touched is develop's: confirm with `git diff --quiet <base> HEAD -- <file>`, then fix it in a separate `develop` commit (ask first) rather than `--no-verify`.
- Push with keepalive and a full log (the hook runs ~11–17 min): `GIT_SSH_COMMAND="ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=10" git push -u origin <branch> > <scratchpad>/push.log 2>&1` in the background; then `git ls-remote --heads origin <branch>`.
- PR: write the body to a scratchpad file (`rtk gh` drops stdin bodies) — ticket table with Layer and Commit columns, product decisions, release notes (deploy order, migrations, env keys, permission seeding), verification counts, **what still needs a browser/device check**, failures that are develop's. `rtk gh pr create --base <base> --head <branch> --body-file <file>`, then check the body length. Stacked work: base = the parent branch.

## 7. Report

Per-ticket status table, commits, PR link, what is verified and what is not, release steps, and a ready-to-paste Jira comment per ticket (1–2 lines, `PR #<n>` filled in). Offer — don't do — merging; never merge or delete branches.
