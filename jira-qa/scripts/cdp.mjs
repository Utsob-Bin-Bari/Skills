#!/usr/bin/env node
// Evaluates JS inside the running app through Metro's inspector socket, with __qa (qa-helpers.js) installed.
// usage: QA_DEVICE="iPhone 18 Pro" node cdp.mjs "__qa.texts()" | <file.js>
import fs from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(new URL('../../../../package.json', import.meta.url))
const WebSocket = require('ws')
const METRO = 'http://127.0.0.1:8081'

const arg = process.argv[2]
if (!arg) {
  console.error('usage: node cdp.mjs "<js expression>" | <file.js>')
  process.exit(2)
}
const helpers = fs.readFileSync(new URL('./qa-helpers.js', import.meta.url), 'utf8')
const expression = `${helpers}\n;${arg.endsWith('.js') ? fs.readFileSync(arg, 'utf8') : arg}`

const targets = await (await fetch(`${METRO}/json/list`)).json()
const want = process.env.QA_DEVICE
const target =
  (want && targets.find(t => t.title?.includes(want) && t.webSocketDebuggerUrl)) || targets.find(t => t.webSocketDebuggerUrl)
if (!target) {
  console.error('No debuggable app on Metro :8081. Is the app open on the simulator?')
  process.exit(1)
}

// Metro and Expo reject any other origin (401 / close 1006).
const ws = new WebSocket(target.webSocketDebuggerUrl, { origin: METRO })
ws.on('open', () =>
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })),
)
ws.on('message', raw => {
  const msg = JSON.parse(raw)
  if (msg.id !== 1) return
  const r = msg.result
  console.log(JSON.stringify(r?.exceptionDetails ?? r?.result?.value ?? r, null, 1))
  process.exit(r?.exceptionDetails ? 1 : 0)
})
ws.on('error', e => {
  console.error(e.message)
  process.exit(1)
})
setTimeout(() => {
  console.error('timeout')
  process.exit(1)
}, 15000)
