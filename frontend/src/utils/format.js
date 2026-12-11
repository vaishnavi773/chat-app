const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function isSameDay(a, b) {
  const x = new Date(a)
  const y = new Date(b)
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate()
}

/** "Today", "Yesterday", "Mon", or "12 Mar 2026" – for day separators. */
export function formatDay(iso) {
  const d = new Date(iso)
  const now = new Date()
  if (isSameDay(d, now)) return 'Today'
  if (isSameDay(d, new Date(now - DAY))) return 'Yesterday'
  if (now - d < 6 * DAY) return d.toLocaleDateString([], { weekday: 'long' })
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Compact timestamp for lists: "14:05", "Yesterday", "Mon", "12/03/26". */
export function formatListTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  if (isSameDay(d, now)) return formatTime(iso)
  if (isSameDay(d, new Date(now - DAY))) return 'Yesterday'
  if (now - d < 6 * DAY) return d.toLocaleDateString([], { weekday: 'short' })
  return d.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' })
}

export function lastSeenText(user) {
  if (!user) return ''
  if (user.is_online) return 'Online'
  if (!user.last_seen) return 'Offline'
  const diff = Date.now() - new Date(user.last_seen)
  if (diff < MINUTE) return 'Last seen just now'
  if (diff < HOUR) return `Last seen ${Math.floor(diff / MINUTE)}m ago`
  if (diff < DAY) return `Last seen ${Math.floor(diff / HOUR)}h ago`
  return `Last seen ${formatDay(user.last_seen).toLowerCase()}`
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
