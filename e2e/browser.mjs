// Browser end-to-end test: two real browser sessions, UI login, chat, and a real WebRTC video call.
import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const BASE = 'http://localhost:8000'
const SHOTS = process.argv[2] || 'screenshots'
mkdirSync(SHOTS, { recursive: true })
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
})
const ok = (m) => console.log('✔', m)

async function session(username) {
  const ctx = await browser.createBrowserContext()
  const page = await ctx.newPage()
  await page.setViewport({ width: 1280, height: 800 })
  page.on('pageerror', (e) => console.log(`[${username} pageerror]`, e.message))
  page.on('console', (m) => m.type() === 'error' && console.log(`[${username} console]`, m.text()))
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' })
  await page.type('input[autocomplete="username"]', username)
  await page.type('input[type="password"]', 'VibeDemo#2026')
  await page.click('button.btn.primary')
  await page.waitForSelector('.rail')
  return page
}

const alice = await session('alice')
const bob = await session('bob')
ok('alice and bob logged in through the UI')
await alice.screenshot({ path: `${SHOTS}/1-chats.png` })

const bobId = await alice.evaluate(async () => {
  const r = await fetch('/api/users/?search=bob', { headers: { Authorization: `Token ${sessionStorage.getItem('vibe.token')}` } })
  return (await r.json())[0].id
})

await alice.goto(`${BASE}/chat/${bobId}`, { waitUntil: 'networkidle0' })
await alice.waitForFunction(() => document.querySelector('.chat-peer-status')?.textContent === 'Online')
ok('alice sees bob "Online" in chat header')
await alice.type('.composer textarea', 'Hello from the browser test! 🎉')
await alice.keyboard.press('Enter')
await bob.waitForFunction(() => [...document.querySelectorAll('.convo-preview')].some((e) => e.textContent.includes('Hello from the browser test')))
ok('bob got the message live in his conversation list')
await bob.screenshot({ path: `${SHOTS}/2-bob-list.png` })

await bob.click('.convo')
await alice.waitForSelector('.bubble-row.mine:last-of-type .tick.read', { timeout: 5000 })
ok('alice sees the blue "read" ticks after bob opens the chat')
await alice.screenshot({ path: `${SHOTS}/3-chat.png` })

await alice.click('button[aria-label="Video call"]')
await bob.waitForSelector('button[aria-label="Accept"]', { timeout: 8000 })
ok('bob gets the incoming video call screen')
await bob.screenshot({ path: `${SHOTS}/4-incoming.png` })
await bob.click('button[aria-label="Accept"]')

const connected = (p) => p.waitForFunction(() => {
  const v = document.querySelector('video.remote-video.live:not(.preview-bg)')
  return v && v.videoWidth > 0 && /^\d+:\d\d$/.test(document.querySelector('.call-topbar span')?.textContent || '')
}, { timeout: 15000 })
await Promise.all([connected(alice), connected(bob)])
ok('WebRTC connected: both sides render the remote video and the call timer')
await new Promise((r) => setTimeout(r, 2500))
await alice.screenshot({ path: `${SHOTS}/5-video-call.png` })

await alice.click('button[aria-label="Mute"]')
await alice.waitForSelector('button[aria-label="Unmute"]')
ok('mute toggle works')

await alice.click('button[aria-label="End call"]')
await bob.waitForFunction(() => !document.querySelector('.call-screen') && document.querySelector('.toast')?.textContent === 'Call ended')
ok('hang-up closes the call on bob\'s side')

await bob.click(`button[aria-label="Voice call"]`)
await alice.waitForSelector('button[aria-label="Decline"]', { timeout: 8000 })
await alice.click('button[aria-label="Decline"]')
await bob.waitForFunction(() => document.querySelector('.toast')?.textContent.includes('declined'))
ok('voice call declined, caller notified')

await bob.goto(`${BASE}/calls`, { waitUntil: 'networkidle0' })
await bob.waitForSelector('.call-row')
await bob.screenshot({ path: `${SHOTS}/6-calls.png` })
await bob.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await bob.waitForFunction(() => document.querySelector('.list-section')?.textContent === 'People')
ok('sidebar lists conversations and People')
await bob.screenshot({ path: `${SHOTS}/7-people.png` })
await bob.goto(`${BASE}/profile`, { waitUntil: 'networkidle0' })
await bob.screenshot({ path: `${SHOTS}/8-profile.png` })
const p = await (await browser.createBrowserContext()).newPage()
await p.setViewport({ width: 1280, height: 800 })
await p.goto(`${BASE}/register`, { waitUntil: 'networkidle0' })
await p.screenshot({ path: `${SHOTS}/0-register.png` })
ok('screenshots saved')

await browser.close()
console.log('\nALL BROWSER CHECKS PASSED')
