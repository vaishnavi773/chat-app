import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Avatar from '../components/Avatar.jsx'
import { BackIcon, ChatIcon, PhoneIcon, PinIcon, VideoIcon } from '../components/Icons.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useCall } from '../context/CallContext.jsx'
import { useChat } from '../context/ChatContext.jsx'
import { lastSeenText } from '../utils/format.js'

const GENDER = { male: 'Man', female: 'Woman', other: 'Non-binary / other' }

export default function UserPage() {
  const id = Number(useParams().userId)
  const { user: me } = useAuth()
  const { users, ensureUser } = useChat()
  const { call, startCall } = useCall()
  const navigate = useNavigate()
  const [error, setError] = useState(null)
  const user = users[id]

  useEffect(() => {
    if (id === me.id) navigate('/profile', { replace: true })
    else ensureUser(id).catch(() => setError('This profile does not exist.'))
  }, [id, me.id, ensureUser, navigate])

  if (error) return <div className="empty-state"><h3>{error}</h3></div>
  if (!user) return <div className="empty-state"><p>Loading…</p></div>
  const canCall = call.status === 'idle'

  return (
    <div className="page narrow">
      <button className="btn ghost small back-link" onClick={() => navigate(-1)}><BackIcon size={18} /> Back</button>
      <section className="card profile-view">
        <div className="profile-cover" />
        <div className="profile-head">
          <Avatar user={user} size={120} showStatus />
          <h2>{user.name}{user.age ? <span className="age">, {user.age}</span> : null}</h2>
          <div className="muted">@{user.username}</div>
          <div className={`presence-pill ${user.is_online ? 'online' : ''}`}>{lastSeenText(user)}</div>
        </div>
        <div className="profile-actions">
          <button className="btn primary" onClick={() => navigate(`/chat/${user.id}`)}><ChatIcon size={18} /> Message</button>
          <button className="btn soft" disabled={!canCall} onClick={() => startCall(user, 'audio')}><PhoneIcon size={18} /> Voice</button>
          <button className="btn soft" disabled={!canCall} onClick={() => startCall(user, 'video')}><VideoIcon size={18} /> Video</button>
        </div>
        <div className="profile-details">
          {user.bio && (<><h4>About</h4><p>{user.bio}</p></>)}
          <div className="facts">
            {user.location && <span><PinIcon size={15} /> {user.location}</span>}
            {user.gender && <span>{GENDER[user.gender]}</span>}
          </div>
          {user.interests?.length > 0 && (
            <>
              <h4>Interests</h4>
              <div className="tags">{user.interests.map((t) => <span key={t} className="tag">{t}</span>)}</div>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
