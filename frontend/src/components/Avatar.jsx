const GRADIENTS = [
  ['#ff4f8b', '#ff8a5c'], ['#8b5cf6', '#ec4899'], ['#06b6d4', '#6366f1'],
  ['#f59e0b', '#ef4444'], ['#10b981', '#3b82f6'], ['#a855f7', '#6366f1'],
]

function initials(name = '?') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'
}

/** Profile picture with an initials fallback and an optional online dot. */
export default function Avatar({ user, size = 44, showStatus = false }) {
  const name = user?.name || user?.display_name || user?.username || '?'
  const [a, b] = GRADIENTS[(user?.id || 0) % GRADIENTS.length]
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {user?.avatar ? (
        <img src={user.avatar} alt={name} />
      ) : (
        <div className="avatar-fallback" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>{initials(name)}</div>
      )}
      {showStatus && <span className={`status-dot ${user?.is_online ? 'online' : ''}`} style={{ width: Math.min(size * 0.28, 22), height: Math.min(size * 0.28, 22), right: size > 80 ? size * 0.06 : 0, bottom: size > 80 ? size * 0.06 : 0 }} />}
    </div>
  )
}
