import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useCall } from '../context/CallContext.jsx'
import { useChat } from '../context/ChatContext.jsx'
import { useSocket } from '../context/SocketContext.jsx'
import { formatDay, formatTime, isSameDay, lastSeenText } from '../utils/format.js'
import Avatar from './Avatar.jsx'
import { AlertIcon, BackIcon, CheckAllIcon, CheckIcon, ClockIcon, PhoneIcon, SendIcon, SmileIcon, VideoIcon } from './Icons.jsx'

const QUICK_EMOJI = ['😀', '😂', '😍', '🥰', '😘', '😎', '🤔', '😢', '🔥', '❤️', '👍', '🙏', '🎉', '✨', '👋', '😉']

function Ticks({ message }) {
  if (message.failed) return <AlertIcon size={14} className="tick failed" title="Not sent" />
  if (message.pending) return <ClockIcon size={13} className="tick" />
  if (message.read_at) return <CheckAllIcon size={15} className="tick read" />
  return <CheckIcon size={15} className="tick" />
}

export default function ChatWindow({ userId }) {
  const { user: me } = useAuth()
  const { status } = useSocket()
  const { call, startCall } = useCall()
  const { users, threads, typing, ensureUser, loadHistory, sendMessage, sendTyping, setActive } = useChat()
  const navigate = useNavigate()

  const user = users[userId]
  const thread = threads[userId]
  const [text, setText] = useState('')
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [error, setError] = useState(null)
  const [showEmoji, setShowEmoji] = useState(false)
  const scrollRef = useRef(null)
  const inputRef = useRef(null)
  const prevHeight = useRef(null)
  const stickToBottom = useRef(true)

  useEffect(() => {
    ensureUser(userId).catch(() => setError('User not found.'))
  }, [userId, ensureUser])

  useEffect(() => {
    if (!thread) loadHistory(userId).catch((e) => setError(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, Boolean(thread)])

  useEffect(() => {
    setActive(userId)
    return () => setActive(null)
  }, [userId, setActive])

  useEffect(() => inputRef.current?.focus(), [userId])

  // Keep the view pinned to the newest message, or keep position when older ones load.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    if (prevHeight.current != null) {
      el.scrollTop = el.scrollHeight - prevHeight.current
      prevHeight.current = null
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [thread?.items, typing[userId]])

  const onScroll = () => {
    const el = scrollRef.current
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    if (el.scrollTop < 60 && thread?.hasMore && !loadingOlder) loadOlder()
  }

  const loadOlder = async () => {
    setLoadingOlder(true)
    prevHeight.current = scrollRef.current.scrollHeight
    try {
      await loadHistory(userId, true)
    } catch {
      prevHeight.current = null
    } finally {
      setLoadingOlder(false)
    }
  }

  const submit = (e) => {
    e?.preventDefault()
    const content = text.trim()
    if (!content) return
    stickToBottom.current = true
    sendMessage(userId, content)
    setText('')
    setShowEmoji(false)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const onChange = (e) => {
    setText(e.target.value)
    if (e.target.value) sendTyping(userId)
  }

  if (error && !user) {
    return <div className="empty-state"><h3>{error}</h3><Link to="/" className="btn small">Back to chats</Link></div>
  }

  const items = thread?.items || []
  const canCall = call.status === 'idle' && user
  const isTyping = Boolean(typing[userId])

  return (
    <div className="chat">
      <header className="chat-header">
        <button className="icon-btn back-btn" onClick={() => navigate('/')} aria-label="Back"><BackIcon /></button>
        <Link to={`/users/${userId}`} className="chat-peer">
          <Avatar user={user} size={42} showStatus />
          <div>
            <div className="chat-peer-name">{user?.name || '…'}</div>
            <div className={`chat-peer-status ${user?.is_online ? 'online' : ''}`}>
              {isTyping ? <span className="typing-text">typing…</span> : lastSeenText(user)}
            </div>
          </div>
        </Link>
        <div className="chat-actions">
          <button className="icon-btn" disabled={!canCall} onClick={() => startCall(user, 'audio')} title="Voice call" aria-label="Voice call">
            <PhoneIcon />
          </button>
          <button className="icon-btn" disabled={!canCall} onClick={() => startCall(user, 'video')} title="Video call" aria-label="Video call">
            <VideoIcon />
          </button>
        </div>
      </header>

      <div className="messages" ref={scrollRef} onScroll={onScroll}>
        {thread?.hasMore && (
          <button className="load-older" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? 'Loading…' : 'Load earlier messages'}
          </button>
        )}
        {!thread && <div className="messages-loading">Loading messages…</div>}
        {thread && items.length === 0 && user && (
          <div className="say-hi">
            <Avatar user={user} size={84} />
            <h3>{user.name}</h3>
            <p>Say hi 👋 and start the conversation.</p>
          </div>
        )}
        {items.map((m, i) => {
          const prev = items[i - 1]
          const next = items[i + 1]
          const mine = m.sender === me.id
          const newDay = !prev || !isSameDay(prev.created_at, m.created_at)
          const lastInGroup = !next || next.sender !== m.sender || !isSameDay(next.created_at, m.created_at)
          return (
            <Fragment key={m.id || m.client_id}>
              {newDay && <div className="day-sep"><span>{formatDay(m.created_at)}</span></div>}
              <div className={`bubble-row ${mine ? 'mine' : 'theirs'} ${lastInGroup ? 'last' : ''}`}>
                <div className={`bubble ${m.failed ? 'failed' : ''}`}>
                  <span className="bubble-text">{m.content}</span>
                  <span className="bubble-meta">
                    {formatTime(m.created_at)}
                    {mine && <Ticks message={m} />}
                  </span>
                </div>
              </div>
            </Fragment>
          )
        })}
        {isTyping && (
          <div className="bubble-row theirs last">
            <div className="bubble typing-bubble"><span /><span /><span /></div>
          </div>
        )}
      </div>

      <form className="composer" onSubmit={submit}>
        <div className="emoji-wrap">
          <button type="button" className="icon-btn" onClick={() => setShowEmoji((s) => !s)} aria-label="Emoji"><SmileIcon /></button>
          {showEmoji && (
            <div className="emoji-pop">
              {QUICK_EMOJI.map((em) => (
                <button type="button" key={em} onClick={() => { setText((t) => t + em); inputRef.current?.focus() }}>{em}</button>
              ))}
            </div>
          )}
        </div>
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          onChange={onChange}
          onKeyDown={onKeyDown}
          maxLength={4000}
          placeholder={status === 'connected' ? 'Type a message' : 'Reconnecting…'}
          disabled={status !== 'connected'}
        />
        <button className="send-btn" disabled={!text.trim() || status !== 'connected'} aria-label="Send">
          <SendIcon size={20} />
        </button>
      </form>
    </div>
  )
}
