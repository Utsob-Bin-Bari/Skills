---
name: profile-check-enhancement
description: Audit, score and fix a developer's job-search profile across GitHub, LinkedIn, portfolio site and CV, optionally tailored to a target company or job post. Collects the links and files, captures LinkedIn from the logged-in browser, checks consistency, evidence and leaks, scores each source, plans fixes, applies the ones it can (CV, portfolio, GitHub), and walks the user through LinkedIn one clipboard step at a time. Use for "check my profile", "improve my CV/LinkedIn/GitHub/portfolio", "get me ready for Arc/Toptal/remote jobs", "tailor my CV to this job post", "/profile-check-enhancement".
---

# Profile check and enhancement

Four sources must tell one story: **CV, LinkedIn, GitHub, portfolio**. Screeners and AI matchers cross-check them, so every title, date, metric and link must agree, and every claim must survive a click. Work in five phases and do not skip ahead: a fix planned before the facts are confirmed gets redone.

References, read when the phase needs them:
- [references/checks.md](references/checks.md): what to check in each source, leak patterns, evidence checks
- [references/scoring.md](references/scoring.md): rubric, blind-scoring agents, output tables
- [references/linkedin-guide.md](references/linkedin-guide.md): capture methods and the step-by-step LinkedIn walkthrough, with every UI trap found so far
- [scripts/capture-linkedin.sh](scripts/capture-linkedin.sh): capture LinkedIn text + screenshots from the user's logged-in Chrome
- [scripts/pdf-text.sh](scripts/pdf-text.sh): page count and extracted text of a PDF (what ATS parsers see)

## Phase 1: intake

Ask with AskUserQuestion (one round, up to 4 questions), then free text for links:

1. **Sources:** GitHub username, LinkedIn URL, portfolio URL (and its repo + deploy branches if they want site changes), CV file path (PDF, HTML, DOCX) and, if it exists, the CV's source file.
2. **Target (optional):** the kind of role/platform (Arc.dev, Toptal, a company), or a pasted job post. A job post means a **tailored CV** in addition to the general one (Phase 4).
3. **Visibility:** does the current employer know they are looking? This decides whether "Open to work" / "open to remote" text may be public. Ask; never assume.
4. **Access:** GitHub CLI logged in (`gh auth status`; profile edits need `gh auth refresh -h github.com -s user`), and LinkedIn logged in on a browser (Chrome works best, see the LinkedIn guide). If not logged in, ask them to log in and say when.

Then read everything before judging anything: the CV text (`scripts/pdf-text.sh` for PDFs), the portfolio HTML **as served** (`curl -s URL`, not a browser: this is what crawlers, link previews and screeners' tools see), GitHub via `gh api`, LinkedIn via the capture script. Save captures in the scratchpad.

## Phase 2: validate and score

Run the checks in [references/checks.md](references/checks.md):
- **Consistency matrix**: one row per fact (name, headline/title per role, company names, dates, location/timezone, availability, key metrics, links), one column per source. Every mismatch is a finding.
- **Evidence**: every claim a screener can click must hold up (repo really does what the CV says; listed libraries are actually imported; "live" apps are live; numbers have a source).
- **Leaks**: public repos and published files must not carry an employer's or client's names, bundle IDs, Apple Team IDs, OAuth client IDs, keys, or verbatim client code. Scan current files AND git history.
- **Readability**: CV parses cleanly as text; portfolio content exists without JavaScript; link previews (og tags, og:image) render.

Score with [references/scoring.md](references/scoring.md). For an unanchored second opinion, launch 2 blind scoring agents in parallel (one ATS/recruiter, one engineer), giving them only the files and the target, never your own findings. Present one tick-box table per source (✅ fine, ⬜ missing/user action, ⚠️ problem) plus scores.

## Phase 3: plan

Order fixes by impact on getting shortlisted: leaks and false claims first, then missing evidence (projects, links, measured results), then consistency, then wording and polish.

Facts only the user knows are **questions, never guesses**: exact titles, dates, team size, metrics (users, crash-free rate, ratings), what they personally built, whether a feature (e.g. video calling) existed. Ask with AskUserQuestion, recommended option first. A metric you cannot source does not go in. If a fact is weak (tiny user base), say so and leave it out rather than invite "out of how many?".

Decisions to put to the user, not take: making repos private or deleting them, publishing work-derived code, rewriting git history, public job-seeking text, merging to a live branch.

## Phase 4: execute

Do everything that has an API or a file yourself; verify each change where it lives (re-fetch it), not from memory.

- **CV**: edit the source (HTML is easiest to keep clean), reprint, re-run `scripts/pdf-text.sh`: page count unchanged (usually 2), text extracts in order, no split dates or orphaned bullets. Formatting rules that keep PDFs ATS-clean are in checks.md. **Tailored CV**: copy to `<name>_<company>.html`, reorder bullets and skills to the job post's must-haves, mirror its exact terms where true, never add skills they lack; report which requirements are met, partly met, missing.
- **Portfolio**: fix text, pre-render if content needs JS, add og/twitter tags + a 1200×627 og:image + schema.org Person JSON-LD. Deploy to the preview branch first; verify the served HTML with curl.
- **GitHub**: profile fields (`gh api -X PATCH /user`), social links (`POST /user/social_accounts`), profile README (contents API), repo descriptions/topics (`gh repo edit`), READMEs for pinned repos written from the actual code, `.gitignore` for committed config. Pinning has no API: give the user the steps.
- **Commits and pushes**: only when the user has asked for that push; never merge to a live branch or force-push without an explicit yes in that message. No AI attribution lines unless the user wants them.

## Phase 5: LinkedIn walkthrough, then verify

LinkedIn has no edit API and its terms forbid automating edits, so guide the user: follow [references/linkedin-guide.md](references/linkedin-guide.md). One change per message: put the exact text on the clipboard (`LC_ALL=en_US.UTF-8 pbcopy`), give numbered clicks, wait for "next". Re-copy instantly on "copy again".

Finish by re-capturing every source, re-scoring, and showing before → after scores with the remaining user-only items (pins, banner image, anything unverifiable). Say plainly what you could not check.

## Rules learned the hard way

- Read before you score; confirm before you fix; verify after you change.
- Check identifier formats, not just names, before publishing anything: a "names removed" pass still leaked an Apple Team ID and an OAuth client ID.
- A repo's description must match its code: one "Maps R&D" repo was really an early client app.
- Never claim a library or feature the code doesn't use (grep the imports).
- Privacy: no personal details in requests to outside services; screenshots only of the profile tab (capture the window, not the screen: other apps hold work chats).
