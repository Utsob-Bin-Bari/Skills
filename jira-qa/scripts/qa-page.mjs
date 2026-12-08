#!/usr/bin/env node
// Keeps <dir>/state.json and re-renders <dir>/index.html after every change.
import fs from 'node:fs'
import path from 'node:path'

const USAGE = `usage:
  qa-page.mjs init <dir> <plan.json>
  qa-page.mjs case <dir> <case-id> <not-run|pass|fail|blocked|manual> "<notes>" [shots/x.png ...]
  qa-page.mjs finding <dir> '<json>'      upsert by "id"; leave id out to add one (prints the id)
  qa-page.mjs verdict <dir> <in-progress|passed|failed> ["<summary>"]
  qa-page.mjs log <dir> "<text>"
  qa-page.mjs render <dir>`
const CASE_STATUSES = ['not-run', 'pass', 'fail', 'blocked', 'manual']
const VERDICTS = ['in-progress', 'passed', 'failed']

const die = msg => {
  console.error(msg)
  process.exit(1)
}
const [cmd, dir, ...rest] = process.argv.slice(2)
if (!cmd || !dir) die(USAGE)
const stateFile = path.join(dir, 'state.json')

let s
if (cmd === 'init') {
  const plan = JSON.parse(fs.readFileSync(rest[0] ?? die(USAGE), 'utf8'))
  if (!plan.ticket?.key || !plan.cases?.length) die('plan.json needs ticket.key and a non-empty cases array')
  s = {
    ticket: plan.ticket,
    device: plan.device ?? '',
    verdict: 'in-progress',
    summary: '',
    findings: [],
    log: [],
    cases: plan.cases.map(c => ({
      ...c,
      status: c.manual ? 'manual' : 'not-run',
      notes: c.manual ? `Manual: ${c.manual}` : '',
      shots: [],
      runs: [],
    })),
  }
  fs.mkdirSync(path.join(dir, 'shots'), { recursive: true })
} else {
  s = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  if (cmd === 'case') {
    const [id, status, notes = '', ...shots] = rest
    const c = s.cases.find(x => x.id === id) ?? die(`no case ${id}`)
    if (!CASE_STATUSES.includes(status)) die(`status must be one of: ${CASE_STATUSES.join(', ')}`)
    Object.assign(c, { status, notes, shots: shots.length ? shots : c.shots })
    c.runs.push(status)
  } else if (cmd === 'finding') {
    const f = JSON.parse(rest[0] ?? die(USAGE))
    let cur = s.findings.find(x => x.id === f.id)
    if (cur) Object.assign(cur, f)
    else s.findings.push((cur = { status: 'open', ...f, id: Math.max(0, ...s.findings.map(x => x.id)) + 1 }))
    console.log(cur.id)
  } else if (cmd === 'verdict') {
    if (!VERDICTS.includes(rest[0])) die(`verdict must be one of: ${VERDICTS.join(', ')}`)
    s.verdict = rest[0]
    if (rest[1]) s.summary = rest[1]
  } else if (cmd === 'log') {
    s.log.push(rest[0] ?? die(USAGE))
  } else if (cmd !== 'render') {
    die(USAGE)
  }
}

fs.writeFileSync(stateFile, `${JSON.stringify(s, null, 2)}\n`)
fs.writeFileSync(path.join(dir, 'index.html'), render(s))

function render(s) {
  const esc = v => String(v ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])
  const TAGS = {
    pass: ['ok', 'Pass'],
    fail: ['bug', 'Fail'],
    blocked: ['ask', 'Blocked'],
    manual: ['ask', 'Needs manual test'],
    'not-run': ['muted', 'Not run'],
    open: ['bug', 'Open'],
    fixed: ['ask', 'Fixed, awaiting retest'],
    verified: ['ok', 'Fixed and verified'],
    'not-a-bug': ['muted', 'Not a bug'],
    'needs-human': ['ask', 'Needs a human'],
    'in-progress': ['ask', 'In progress'],
    passed: ['ok', 'Test passed'],
    failed: ['bug', 'Test failed'],
  }
  const tag = k => {
    const [cls, text] = TAGS[k] ?? ['muted', k]
    return `<span class="tag ${cls}">${esc(text)}</span>`
  }
  const count = st => s.cases.filter(c => c.status === st).length
  const counts = CASE_STATUSES.filter(count).map(st => `${tag(st)} ${count(st)}`).join(' &nbsp; ')

  const caseRows = s.cases
    .map((c, i) => {
      const bugs = s.findings
        .filter(f => f.case === c.id)
        .map(f => `<span class="tag bug">Finding ${f.id}</span>`)
        .join(' ')
      const trail = c.runs.length > 1 ? `<div class="muted small">${c.runs.map(esc).join(' → ')}</div>` : ''
      const shots = c.shots.map(p => `<a href="${esc(p)}"><img src="${esc(p)}" alt="${esc(c.id)} screenshot" loading="lazy"></a>`).join('')
      return `<tr><td>${i + 1}</td>
<td><b>${esc(c.id)}</b><br>${esc(c.title)}<div class="muted small">${esc(c.type)}</div></td>
<td><ol>${(c.steps ?? []).map(x => `<li>${esc(x)}</li>`).join('')}</ol><b>Expected:</b> ${esc(c.expected)}</td>
<td>${tag(c.status)} ${bugs}${trail}</td>
<td>${esc(c.notes)}${shots ? `<div class="shots">${shots}</div>` : ''}</td></tr>`
    })
    .join('\n')

  const findingRows = s.findings
    .map(
      f => `<tr><td>${f.id}</td>
<td><b>${esc(f.title)}</b><div class="muted small">${esc(f.case)} · ${esc(f.severity)}</div></td>
<td><b>Observed:</b> ${esc(f.observed)}<br><b>Expected:</b> ${esc(f.expected)}</td>
<td>${tag(f.status)}</td>
<td>${f.rootCause ? `<b>Root cause:</b> ${esc(f.rootCause)}<br>` : ''}${f.fix ? `<b>Fix:</b> ${esc(f.fix)}<br>` : ''}${(f.files ?? []).map(x => `<code>${esc(x)}</code>`).join(' ')}${f.notes ? `<div class="muted">${esc(f.notes)}</div>` : ''}</td></tr>`,
    )
    .join('\n')

  const t = s.ticket
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${s.verdict === 'in-progress' ? '<meta http-equiv="refresh" content="15">' : ''}
<title>${esc(t.key)} QA</title>
<style>
  :root { --bg:#f7f7f8; --card:#fff; --ink:#1c1d22; --muted:#5d6070; --line:#e3e4ea; --ok:#1d7a46; --ok-bg:#e3f4ea; --bug:#b42318; --bug-bg:#fde8e6; --ask:#8a5a00; --ask-bg:#fdf1d8; --mute-bg:#e6e8ec; --link:#2b4fd6; }
  @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg:#121317; --card:#1b1c22; --ink:#ececf1; --muted:#a2a5b4; --line:#2c2e37; --ok:#6fd39a; --ok-bg:#173325; --bug:#ff8b80; --bug-bg:#3a1a18; --ask:#f2c46b; --ask-bg:#3a2c12; --mute-bg:#2c2e37; --link:#8fa8ff; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  main { max-width:1200px; margin:0 auto; padding:24px 16px 64px; }
  h1 { font-size:22px; margin:0 0 4px; } h2 { font-size:17px; margin:32px 0 8px; }
  .wrap { overflow-x:auto; background:var(--card); border:1px solid var(--line); border-radius:10px; }
  table { width:100%; border-collapse:collapse; min-width:860px; }
  th, td { text-align:left; vertical-align:top; padding:10px 12px; border-bottom:1px solid var(--line); }
  th { font-size:12px; text-transform:uppercase; letter-spacing:.04em; color:var(--muted); }
  tr:last-child td { border-bottom:0; }
  ol { margin:0 0 6px; padding-left:18px; }
  a { color:var(--link); } code { font-size:12px; }
  .muted { color:var(--muted); } .small { font-size:12px; }
  .tag { display:inline-block; padding:1px 8px; border-radius:999px; font-size:12px; font-weight:600; white-space:nowrap; }
  .tag.ok { color:var(--ok); background:var(--ok-bg); } .tag.bug { color:var(--bug); background:var(--bug-bg); }
  .tag.ask { color:var(--ask); background:var(--ask-bg); } .tag.muted { color:var(--muted); background:var(--mute-bg); }
  .shots { display:flex; gap:6px; flex-wrap:wrap; margin-top:6px; }
  .shots img { width:72px; border-radius:6px; border:1px solid var(--line); }
</style>
</head>
<body>
<main>
  <h1>${esc(t.key)} — ${esc(t.summary)}</h1>
  <p class="muted">${t.url ? `<a href="${esc(t.url)}">Open in Jira</a> · ` : ''}${esc(s.device)} · ${tag(s.verdict)}</p>
  ${s.summary ? `<p>${esc(s.summary)}</p>` : ''}
  <p>${counts}</p>
  <h2>Test cases</h2>
  <div class="wrap"><table>
    <thead><tr><th>#</th><th>Case</th><th>Steps and expected</th><th>Result</th><th>Notes</th></tr></thead>
    <tbody>
${caseRows}
    </tbody>
  </table></div>
  <h2>Findings</h2>
  ${
    s.findings.length
      ? `<div class="wrap"><table>
    <thead><tr><th>#</th><th>Bug</th><th>Observed / expected</th><th>Status</th><th>Fix</th></tr></thead>
    <tbody>
${findingRows}
    </tbody>
  </table></div>`
      : '<p class="muted">None yet.</p>'
  }
  ${s.log.length ? `<h2>Log</h2><ul>${s.log.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
</main>
</body>
</html>
`
}
