# LinkedIn: capture and guided improvement

LinkedIn has no edit API, returns 999 to curl, and its terms forbid automated edits. Read the user's own profile from their logged-in browser (with their consent), and guide every edit by hand.

## Capture (choose in this order)

1. **`scripts/capture-linkedin.sh`** (macOS + Chrome): finds the profile tab by URL, loads the profile and its detail pages (`/details/experience/`, `/details/projects/`, `/details/skills/`, `/details/education/`, `/details/featured/`, `/details/languages/`), scrolls with JavaScript, saves each page's text and window screenshots.
   - Needs Chrome → View → Developer → **Allow JavaScript from Apple Events** (if the script reports it off, ask the user to enable it).
   - Screenshots need macOS **Screen Recording** permission for the terminal/editor app. Without it, `screencapture` fails with "could not create image from display"; text capture still works.
   - Keystrokes (`System Events key code`) need Accessibility permission and usually fail: scroll with `window.scrollTo`, never keys.
   - Capture the **window** (`screencapture -l <CGWindowID>`), never the whole screen: other apps (chat, work tabs) end up in screen captures. Bring Chrome frontmost with `tell application "System Events" to set frontmost of process "Google Chrome" to true` (plain `activate` sometimes leaves another app in front).
   - Find the tab by URL every time; the user moves and closes tabs, and indexes go stale.
   - The skills page lazy-loads inside its own container, so text capture misses skills. Ask the user for screenshots of the full skills list.
2. **Save to PDF**: profile → Resources (or More) → Save to PDF. Full text, no permissions; misses Featured, Open to work and skills order.
3. **User screenshots** dropped into the chat or onto the Desktop (find them with `find ~/Desktop -mmin -60 -name '*.png'`).

## Walkthrough rules

- One change per message: exact text on the clipboard, numbered clicks, then wait for "next".
- Clipboard: `printf '%s' "…" | LC_ALL=en_US.UTF-8 pbcopy`. Without the UTF-8 locale "·" and "–" garble ("¬∑"). Keep long text in a scratchpad file and re-copy from it the moment the user says "copy again" (typing a title overwrites the clipboard; tell them to type short fields and paste only the long one).
- Tell them to **clear the field first** (⌘A then paste); pasting into a filled field appends.
- Open the profile page itself (`open -a "Google Chrome" <profile URL>`). Guessed edit URLs (`/edit/…`) 404.
- On every Experience edit: keep **"Update your headline"** unticked, or the headline becomes "<Title> at <Company>".
- After pasting multi-paragraph text, check the blank lines survived; re-add with Return where they didn't.

## Order of edits (highest impact first)

1. **Headline**: `<Title> at <Company> · <Platforms> · <Stack> · <Proof, e.g. apps live on the stores>` (+ "Open to remote" only if the employer may see it).
2. **About**: role + years + domains; current headline project with a number; stack; location/timezone/availability; links.
3. **Experience**: titles and dates exactly as the CV; descriptions = CV bullets; skills attached.
4. **Projects**: each shipped app with store links in the description, linked to its role, plus the main in-progress project. Projects take plain URLs without a preview.
5. **Featured**: portfolio link + CV document (**Add a document**, not image). Store-page links fail with "We couldn't load a preview": put them in Projects instead.
6. **Skills**: delete what misclassifies (backend skills on a mobile profile, "Typing", generic "Programming", duplicates, "English as a Second Language"); add the role's real stack; top 5 via About → Top skills. Some tools are missing from LinkedIn's taxonomy (e.g. Expo): skip, the text already carries them.
7. **Open to work**: job titles box is free text ("React Native Developer or Mobile Engineer or …", 200 chars, visible only to the user); locations incl. Remote and target countries; visibility **Recruiters only** when the employer must not see it (LinkedIn tries but doesn't guarantee hiding it from the user's own company's recruiters).
8. **Languages**, **Contact info → Website** ("Portfolio"), **Education** (school vs degree fields; consistent grade wording).

## Link previews

- A portfolio card showing a random page image means no `og:image`: add a 1200×627 image + og tags, deploy, then:
  1. Post Inspector (`https://www.linkedin.com/post-inspector/inspect/<url-encoded URL>`) to refresh LinkedIn's cache;
  2. delete the old Featured card and add the link again (existing cards keep their old image).
