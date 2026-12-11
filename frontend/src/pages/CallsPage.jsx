import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import Avatar from '../components/Avatar.jsx'
import { IncomingIcon, OutgoingIcon, PhoneIcon, VideoIcon } from '../components/Icons.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useCall } from '../context/CallContext.jsx'
import { useChat } from '../context/ChatContext.jsx'
import { formatDuration, formatListTime, formatTime } from '../utils/format.js'

function describe(c, outgoing) {
  switch (c.status) {
    case 'completed':
      return formatDuration(c.duration_seconds)
    case 'rejected':
      return outgoing ? 'Declined' : 'You declined'
    case 'missed':
      return outgoing ? 'No answer' : 'Missed'
    case 'busy':
      return 'Busy'
    case 'ongoing':
    case 'ringing':
      return 'In progress'
    default:
      return c.status
  }
}

export default function CallsPage() {
  const { user: me } = useAuth()
  const { users } = useChat()
  const { call, startCall } = useCall()
  const [calls, setCalls] = useState(null)
  const [error, setError] = useState(null)

  // Refresh whenever a call finishes so the log is current.
  useEffect(() => {
    if (call.status !== 'idle') return
    api('/chat/calls/').then(setCalls).catch((e) => setError(e.message))
  }, [call.status])

  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <h2>Calls</h2>
          <p className="muted">Your recent voice and video calls.</p>
        </div>
      </header>
      {error && <div className="form-error">{error}</div>}
      {calls?.length === 0 && (
        <div className="empty-state small">
          <p>No calls yet. Open a chat and tap the phone or camera button.</p>
        </div>
      )}
      <ul className="call-list card">
        {calls?.map((c) => {
          const outgoing = c.caller.id === me.id
          const peer = users[(outgoing ? c.callee : c.caller).id] || (outgoing ? c.callee : c.caller)
          const missed = !outgoing && (c.status === 'missed' || c.status === 'busy')
          const TypeIcon = c.call_type === 'video' ? VideoIcon : PhoneIcon
          return (
            <li key={c.id} className="call-row">
              <Avatar user={peer} size={44} showStatus />
              <div className="call-info">
                <Link to={`/chat/${peer.id}`} className={`call-name ${missed ? 'missed' : ''}`}>{peer.name}</Link>
                <div className={`call-meta ${missed ? 'missed' : ''}`}>
                  {outgoing ? <OutgoingIcon size={14} /> : <IncomingIcon size={14} />}
                  <TypeIcon size={14} />
                  <span>{describe(c, outgoing)}</span>
                  <span className="sep">·</span>
                  <span>{formatListTime(c.created_at)}{formatListTime(c.created_at).includes(':') ? '' : `, ${formatTime(c.created_at)}`}</span>
                </div>
              </div>
              <button className="icon-btn" disabled={call.status !== 'idle'} onClick={() => startCall(peer, c.call_type)} title="Call back">
                <TypeIcon />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
