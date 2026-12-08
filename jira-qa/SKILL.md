---
name: jira-qa
description: QA a Jira ticket end to end on the iOS simulator. Asks worktree or branch and which branch to start from, fetches the ticket, writes an HTML test plan, runs each case with real taps, fixes the bugs it finds, reviews each fix, retests and reports "test passed". Before a worktree merges back, it pulls the base branch in and resolves conflicts there. Opus plans and reviews; Sonnet tests, fixes and resolves conflicts. Use for "/jira-qa SP-123", "QA this ticket", "test ticket X on the simulator", "merge SP-123 back".
argument-hint: <TICKET-KEY or Jira URL> [spec.pdf ...]
---

# Jira ticket QA on the simulator

Workspace → ticket → HTML test plan → test → bug → fix → review → retest → "test passed" → (worktree) pull base, resolve conflicts → merge back.

The loop is the saved workflow [`.claude/workflows/jira-qa.js`](../../workflows/jira-qa.js). Opus plans, reviews the plan, reviews every fix and merge resolution, and gives the verdict. Sonnet runs each case, writes each fix and resolves merge conflicts. This skill handles the steps that need the user: choosing the workspace, the preflight checks, fetching the ticket, every commit, and anything posted back to Jira.

`S` is this skill's `scripts/` folder: the "Base directory for this skill" shown when it loads, plus `/scripts`. Don't derive it from `git rev-parse`, because a new worktree won't have uncommitted skill files.

## 0. Workspace: always ask

Ask both questions in one AskUserQuestion, every run. Never assume either answer, even when the last run picked one.

1. **Worktree or branch?**
   - Worktree: a separate folder; the main checkout stays as it is.
   - Branch: a new branch in the main checkout, which must be clean.
2. **Which branch should it copy from?** Offer `develop`, the current branch (`git branch --show-current`, if it's different) and the remote branches the user used recently. The user can type any other branch.

Skip the questions only when the user names an existing worktree or branch to continue in. Then `WORK_DIR` is that folder, and `BASE` comes from `git config branch.<branch>.jira-qa-base`, set below. Ask if it's missing.

Branch name: `feat/<KEY>/<slug>` for a story, `fix/<KEY>/<slug>` for a bug (`<slug>` is 2 to 4 lowercase words from the summary). It must match `^(feat|fix|chore|docs|refactor|hotfix|release)/([A-Z]+-[0-9]+|v[0-9.]+)/[a-z0-9-]+$`.

```bash
git fetch origin <BASE>
```

**Worktree.** Run this from the main checkout:

```bash
bash ~/.ccr/scripts/worktree.sh start <slug> --ticket <KEY> --base origin/<BASE>
# worktree.sh names the branch feat/<KEY>/<slug>; for a bug, rename it:
#   git -C <path> branch -m fix/<KEY>/<slug>
cd <path it prints> && bun install --frozen-lockfile
```

**Branch.** If `git status --porcelain` isn't empty, stop and ask. Never stash, because this repo's stashes collide.

```bash
git switch -c <branch> origin/<BASE>
```

Then record the base for later runs with `git config branch.<branch>.jira-qa-base <BASE>`. `WORK_DIR` is the worktree path, or the main checkout in branch mode.

## 1. Preflight

Stop at the first failure and give the user the fix.

| Check                           | How                                                                                                                                                                       | Fix                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Atlassian MCP                   | ToolSearch `getJiraIssue` finds it                                                                                                                                        | Setup A                                                                                                |
| MobileBuildMCP                  | ToolSearch `snapshot_ui tap` finds both tools                                                                                                                             | Setup B                                                                                                |
| One iPhone simulator booted     | `xcrun simctl list devices booted`. Note its name and UDID                                                                                                                | `open -a Simulator`                                                                                    |
| Metro running from `WORK_DIR`   | `curl -s 127.0.0.1:8081/status` prints `packager-status:running`, and `lsof -a -d cwd -p "$(lsof -t -iTCP:8081 -sTCP:LISTEN \| head -1)" -Fn \| tail -1` is inside `WORK_DIR` | Stop any other Metro, then `cd "$WORK_DIR/apps/mobile" && bun run start`. Fixes only reach the app if Metro serves `WORK_DIR` |
| App open and drivable           | `QA_DEVICE="<name>" node "$S/cdp.mjs" "__qa.texts().slice(0, 8)"` prints on-screen text                                                                                   | Open the dev build. If it isn't installed, run `bun run ios` in `$WORK_DIR/apps/mobile`              |

## 2. Fetch the ticket

- Take the key from the argument. A URL ends in it (`…/browse/SP-123`).
- Call `getAccessibleAtlassianResources` once for the cloudId. Then use `getJiraIssue` and `listJiraIssueComments` to read the summary, type, description, acceptance criteria (a field, or a section of the description), comments, linked issues and attachment names. A later comment that changes a decision overrides the description.
- Build `body` as Markdown: the description, the acceptance criteria and the comments that matter.
- **Specs:** use the PDF paths given in the argument. Use `downloadJiraIssueAttachment` for a spec attached to the ticket. Don't guess a spec's contents.
- **Accounts:** if the cases need a logged-in user, read `${QA_HOME:-$HOME/Documents/qa-notes}/accounts.md`, which lives outside the repo. If it's missing, ask. Never write credentials into the repo.
- **A story whose feature isn't built yet** has to be built first: `/ccr <KEY>` in `WORK_DIR`. This skill tests and fixes; it doesn't implement whole features.

## 3. Run the tests

```bash
OUT="${QA_HOME:-$HOME/Documents/qa-notes}/tickets/<KEY>"
mkdir -p "$OUT/shots"
```

A previous run's `state.json` gets replaced (its screenshots stay); say so. Then:

```js
Workflow({ name: 'jira-qa', args: {
  mode: 'test',
  ticket: { key, summary, url, body },
  workDir: WORK_DIR, base: BASE, branch: '<branch>',
  specs: ['/abs/path/spec.pdf'],          // optional
  accounts: '<accounts.md text>',          // optional
  outDir: OUT, scripts: S, device: '<simulator name>', udid: '<UDID>',
  // optional: maxRounds (3), appId ('com.example.app'), devClientUrl
} })
```

Once Plan finishes, tell the user to `open "$OUT/index.html"`. The page refreshes itself until the verdict.

## 4. Report

- **Passed:** say `<KEY>: test passed`, then give the summary and any cases left for manual testing.
- **Failed:** list the open findings and the reason for each (needs a human, native rebuild, blocked environment), and link the page.
- **Changed files:** `git -C "$WORK_DIR" status --short`. Fixes stay uncommitted.
- **Jira:** show the comment draft. Post it, or move the ticket's status, only after the user says so; it's visible to the whole team.
- Then ask what's next: commit, merge back into `<BASE>` (step 5), or leave it. Never commit without that answer; this repo's CLAUDE.md requires an explicit ask.

## 5. Merge back into BASE

When the user asks to merge, confirm once what will happen. In worktree mode that's two commits on `<branch>` (the ticket's changes, then the merge from `<BASE>`) before anything reaches `<BASE>`.

**Worktree mode: pull BASE in first, and resolve conflicts in the worktree.**

1. Commit the ticket's changes in `WORK_DIR`. Stage only this ticket's files, never `git add -A`, and add no Claude attribution.
2. Read `$OUT/state.json`. Then run:
   ```js
   Workflow({ name: 'jira-qa', args: { mode: 'sync', cases: <state.cases>, …same args as step 3 } })
   ```
   Sonnet runs `git merge --no-ff --no-commit origin/<BASE>` in the worktree. It resolves every conflict there: `bun.lock` is regenerated, never hand-merged, and code keeps both sides' intent. Opus reviews the resolution. If the merge brought app changes, the ticket's cases are retested on the simulator, with the same fix and review loop.
3. Look at the result:
   - **Passed:** run `git -C "$WORK_DIR" commit --no-edit` to finish the merge.
   - **needsHuman:** show both sides of each listed file and let the user decide.
   - **Failed:** report it. Don't commit, and leave the merge in progress.
4. Merge into `<BASE>` the way the user picks. A PR to `<BASE>` (`gh pr create --base <BASE>`) is this org's default; it squash-merges. Or the user merges it themselves. Push or open a PR only on their explicit ask.
5. After the PR merges, `/ccr archive-cycle` removes the worktree.

**Branch mode:** commit, then a PR to `<BASE>` or the user's own merge. There's no sync step.

## Setup (once per Mac)

**A. Atlassian (Jira).** Run `claude mcp add --transport http -s user atlassian "https://mcp.atlassian.com/v2/mcp?tools=all"`, then `claude mcp login atlassian` in an interactive terminal. The sign-in page is Atlassian's, in your default browser. Restart Claude Code. `?tools=all` lists every Jira tool by name (getJiraIssue, transitionJiraIssue, …) instead of v2's discovery/execute pair.

**B. MobileBuildMCP (simulator).** Builds, installs, launches, takes screenshots and taps through the bundled AXe. It needs no idb.

```bash
brew tap getsentry/xcodebuildmcp
brew trust --formula getsentry/xcodebuildmcp/mobilebuildmcp
brew install mobilebuildmcp
claude mcp add-json -s user mobilebuildmcp '{"type":"stdio","command":"/opt/homebrew/bin/mobilebuildmcp","args":["mcp"],"env":{"MOBILEBUILDMCP_ENABLED_WORKFLOWS":"simulator,ui-automation","MOBILEBUILDMCP_SENTRY_DISABLED":"true"}}'
```

`ui-automation` adds tap, type and swipe; the default `simulator` set only builds, launches and takes screenshots. Sentry telemetry is off because this app handles customer data. Restart Claude Code, and `/mcp` lists `mobilebuildmcp`. (`mobilebuildmcp-doctor` is broken in 2.7.1; ignore it.)

## Limits

- One simulator, so cases run one at a time.
- iOS only.
- A fix that needs a native rebuild comes back as "needs a human". Metro only hot-reloads JS.
- If two cases in a row are blocked by the environment, the run stops. Fix the environment and run it again.
- Run `/jira-qa` from the main checkout until the skill and workflow are committed. A new worktree only gets committed files.
