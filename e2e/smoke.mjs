// End-to-end smoke test against the running server (Node 22+ has fetch + WebSocket).
const BASE = 'http://127.0.0.1:8000'
const PW = 'VibeDemo#2026'
const log = (...a) => console.log('✔', ...a)

async function login(username) {
  const r = await fetch(`${BASE}/api/auth/login/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: PW }) })
  if (!r.ok) throw new Error(`login ${username} ${r.status}`)
  return r.json()
}

function socket(token) {
  const ws = new WebSocket(`ws://127.0.0.1:8000/ws/?token=${token}`, { headers: { Origin: 'http://localhost:8000' } })
  const queue = []
  const waiters = []
  ws.onmessage = (e) => {
    const ev = JSON.parse(e.data)
    const i = waiters.findIndex((w) => w.pred(ev))
    if (i >= 0) waiters.splice(i, 1)[0].resolve(ev)
    else queue.push(ev)
  }
  ws.wait = (type, extra = () => true) =>
    new Promise((resolve, reject) => {
      const pred = (ev) => ev.type === type && extra(ev)
      const i = queue.findIndex(pred)
      if (i >= 0) return resolve(queue.splice(i, 1)[0])
      waiters.push({ pred, resolve })
      setTimeout(() => reject(new Error(`timeout waiting for ${type}`)), 4000)
    })
  ws.sendJson = (o) => ws.send(JSON.stringify(o))
  return new Promise((res, rej) => { ws.onopen = () => res(ws); ws.onerror = rej })
}

const spa = await fetch(`${BASE}/chat/2`)
if (!(await spa.text()).includes('<div id="root">')) throw new Error('SPA not served')
log('built React app served by Django at deep link /chat/2')

const a = await login('alice')
const b = await login('bob')
log('login alice & bob')

const convos = await (await fetch(`${BASE}/api/chat/conversations/`, { headers: { Authorization: `Token ${a.token}` } })).json()
log('alice conversations:', convos.map((c) => `${c.user.username} (${c.unread_count} unread)`).join(', '))

const wa = await socket(a.token)
const wb = await socket(b.token)
await wa.wait('presence', (e) => e.user_id === b.user.id && e.online)
log('presence: alice sees bob online')

wa.sendJson({ type: 'chat.send', to: b.user.id, content: 'Smoke test hello', client_id: 'x1' })
const got = await wb.wait('chat.message')
log('bob received message:', JSON.stringify(got.message.content))
wb.sendJson({ type: 'chat.typing', to: a.user.id })
await wa.wait('chat.typing')
log('typing indicator delivered')
wb.sendJson({ type: 'chat.read', user_id: a.user.id })
await wa.wait('chat.read', (e) => e.reader === b.user.id)
log('read receipt delivered')

wa.sendJson({ type: 'call.invite', to: b.user.id, call_type: 'video' })
const { call_id } = await wa.wait('call.ringing')
await wb.wait('call.incoming')
log('video call ringing on bob')
wb.sendJson({ type: 'call.accept', call_id })
await wa.wait('call.accepted')
wa.sendJson({ type: 'call.signal', call_id, signal: { sdp: { type: 'offer', sdp: 'v=0' } } })
await wb.wait('call.signal')
log('accepted + SDP relayed')
wa.sendJson({ type: 'call.end', call_id })
await wb.wait('call.ended')
log('hang-up delivered')

wb.sendJson({ type: 'call.invite', to: a.user.id, call_type: 'audio' })
const r2 = await wb.wait('call.ringing')
await wa.wait('call.incoming')
wa.sendJson({ type: 'call.reject', call_id: r2.call_id })
await wb.wait('call.rejected')
log('audio call rejected flow')

const calls = await (await fetch(`${BASE}/api/chat/calls/`, { headers: { Authorization: `Token ${a.token}` } })).json()
log('call log:', calls.slice(0, 2).map((c) => `${c.call_type}/${c.status}/${c.duration_seconds}s`).join(', '))

wb.close()
await wa.wait('presence', (e) => e.user_id === b.user.id && !e.online)
log('presence: bob offline after disconnect')
wa.close()
console.log('\nALL SMOKE CHECKS PASSED')
