# Checks per source

## Consistency matrix (all sources)

| Fact | CV | LinkedIn | GitHub | Portfolio |
|---|---|---|---|---|
| Name (one spelling everywhere) | | | | |
| Current title (exact string) | | | | |
| Each role: title, company, start–end | | | | |
| Location + timezone (e.g. "Berlin (UTC+1)") | | | | |
| Availability (hours overlap, remote) | | | | |
| Years of experience / "since YYYY" | | | | |
| Headline metrics (users, apps, builds/week) | | | | |
| Links (each source links the others) | | | | |

Company names that come from LinkedIn company pages (e.g. "AcmeTech" for "Acme Technologies") are cosmetic; don't flag them.

## CV

- Extract text (`scripts/pdf-text.sh file.pdf`): it must read in order with no merged columns. Count pages; 2 is the norm under 10 years.
- ATS-safe formatting (HTML → PDF via Puppeteer):
  - `font-variant-ligatures: none` (ligatures extract as odd glyphs);
  - no letter-spacing on headings;
  - dates as "Dec 2025 to Present", not dashes (PDF text extractors split lines at dashes);
  - bullets as inline `li::before { content: "• " }`, not absolutely positioned;
  - `white-space: nowrap` on hyphenated terms (`react-native-webrtc`, `8-language`);
  - role headers on one line: "Title | Company | Dates".
- Links: label + hyperlink for long store URLs ("App Store · Google Play"); keep GitHub/LinkedIn/portfolio as visible text in the contact line, because some parsers read only visible text. Check every link annotation resolves.
- Content: a summary that states role + years + domains + current headline project; per role 3–6 bullets led by outcome or scope; measured results with a source; native/platform depth for mobile roles (upgrades, release-only crashes, native modules); explain gaps (startup, study) instead of leaving them.
- Red flags screeners probe: several short stints in one year (prepare a one-line reason each), a "Full Stack" title with no backend evidence, "Senior" without the years, uncountable claims.

## Portfolio

- `curl -s URL | grep -c "<a phrase from the page>"`: zero means the content needs JavaScript; pre-render it (Puppeteer snapshot after build; for CRA's legacy `ReactDOM.render` the snapshot is simply replaced on load).
- `<title>`, meta description, og:title/description/image (1200×627, absolute URL), twitter:card `summary_large_image`, canonical, schema.org `Person` JSON-LD (jobTitle, worksFor, address, alumniOf, sameAs).
- Typos, low-signal items (typing speed, hobbies-as-skills), stats that contradict another source ("3 companies since 2025" beside "since 2023": relabel "3 employers").
- Deep links to projects work; the CV it serves is the current one (download it and diff the text).

## GitHub

- Profile: name, bio (title · platforms · stack), company, location with timezone, website = portfolio, social link to LinkedIn, hireable, avatar.
- Profile README: title, availability, shipped apps with links, current project, stack; matches the CV. curl every link (LinkedIn returns 999 to bots: normal).
- Pinned repos (GraphQL `pinnedItems`): 4–6 strongest; each with description, topics and a README that states goal, how it works, stack, how to run. Write READMEs from the code, not the package.json (grep imports before naming a library).
- Low-signal public repos: archive or make private (ask first).
- Evidence: what the CV says about a repo is what the repo does (e.g. "audio and video" vs `video: false`).

## Leak scan (every public repo and anything about to be published)

Scan current files and history (`git log --all -G '<pattern>' --format=%h`; avoid one huge alternation regex, some greps reject it):

- Names: employers, clients, client app names, internal project codenames, ticket prefixes (`ABC-123`), internal hostnames.
- Identifiers: bundle IDs not `com.example.*`; Apple Team IDs (`appleTeamId`, `DEVELOPMENT_TEAM`: 10 uppercase alphanumerics); App Store app IDs; EAS/Expo project IDs and owners; Google OAuth client IDs (`[0-9]{12}-[a-z0-9]{20,}`); Firebase project IDs and `google-services.json` / `GoogleService-Info.plist`; Supabase URLs; Sentry DSNs.
- Secrets: `AIza…`, `sk_live_` / `pk_live_`, JWTs (`eyJ…`), private keys, `.env` files ever committed.
- Verbatim client or employer code ("quoted verbatim from the codebase"): genericising names doesn't change who owns it. Tell the user; they decide.
- False positives seen: short client names matching inside ordinary words ("personalisation"); `/users/me` routes.
- Fix in a new commit, then decide on history: if the leak is only in the latest unshared commit, amend and `--force-with-lease`; otherwise ask. GitHub may still serve an orphaned commit by SHA until GC; GitHub Support can purge it.

## LinkedIn (from the capture)

Headline, About (paragraph breaks survive?), location, contact website, custom URL, Open to work (titles, locations incl. Remote, visibility), every role vs CV (title, dates, type, workplace, description drift), Projects (live apps with links), Featured (cards render a real preview image), Education (degree vs school field mix-ups), Skills (backend/noise skills that misclassify a mobile dev; top 5), Languages, banner chips vs CV numbers, typos in their own recent comments.
