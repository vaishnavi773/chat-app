import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useChat } from '../context/ChatContext.jsx'
import { formatListTime, lastSeenText } from '../utils/format.js'
import Avatar from './Avatar.jsx'
import { CheckAllIcon, CheckIcon, SearchIcon } from './Icons.jsx'

/**
 * Sidebar: conversations you already have, then "People", everyone else
 * in the app you haven't chatted with yet. Click anyone to open a chat.
 */
export default function ConversationList({ activeId }) {
  const { user: me } = useAuth()
  const { conversations, conversationsLoaded, users, typing, mergeUsers } = useChat()
  const [peopleIds, setPeopleIds] = useState(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    api('/users/')
      .then((list) => {
        mergeUsers(list)
        setPeopleIds(list.map((u) => u.id))
      })
      .catch(() => setPeopleIds([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const q = query.trim().toLowerCase()
  const matches = (u) => !q || u?.name?.toLowerCase().includes(q) || u?.username?.toLowerCase().includes(q)

  const chats = conversations.filter((c) => matches(users[c.userId]))
  const chatted = new Set(conversations.map((c) => c.userId))
  const people = (peopleIds || [])
    .filter((id) => !chatted.has(id))
    .map((id) => users[id])
    .filter((u) => u && matches(u))
    .sort((a, b) => Number(b.is_online) - Number(a.is_online) || a.name.localeCompare(b.name))

  const loading = !conversationsLoaded || peopleIds === null
  const nothingAtAll = !loading && conversations.length === 0 && peopleIds.length === 0

  return (
    <aside className="pane-list">
      <header className="pane-header">
        <h2>Chats</h2>
      </header>
      <div className="search">
        <SearchIcon size={18} />
        <input placeholder="Search chats and people" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="list-scroll">
        {loading && <div className="list-skeleton" />}
        {nothingAtAll && (
          <div className="list-empty">
            <p>No one else has joined yet. Invite a friend to sign up!</p>
          </div>
        )}

        {chats.map(({ userId, last_message: m, unread_count }) => {
          const u = users[userId]
          const mine = m.sender === me.id
          const isTyping = Boolean(typing[userId])
          return (
            <Link key={userId} to={`/chat/${userId}`} className={`convo ${activeId === userId ? 'active' : ''}`}>
              <Avatar user={u} size={48} showStatus />
              <div className="convo-body">
                <div className="convo-top">
                  <span className="convo-name">{u?.name || '…'}</span>
                  <span className={`convo-time ${unread_count ? 'accent' : ''}`}>{formatListTime(m.created_at)}</span>
                </div>
                <div className="convo-bottom">
                  {isTyping ? (
                    <span className="convo-preview typing-text">typing…</span>
                  ) : (
                    <span className="convo-preview">
                      {mine && (m.read_at ? <CheckAllIcon size={15} className="tick read" /> : <CheckIcon size={15} className="tick" />)}
                      {m.content}
                    </span>
                  )}
                  {unread_count > 0 && <span className="unread">{unread_count}</span>}
                </div>
              </div>
            </Link>
          )
        })}

        {!loading && people.length > 0 && <div className="list-section">People</div>}
        {!loading && people.map((u) => (
          <Link key={u.id} to={`/chat/${u.id}`} className={`convo ${activeId === u.id ? 'active' : ''}`}>
            <Avatar user={u} size={48} showStatus />
            <div className="convo-body">
              <div className="convo-top">
                <span className="convo-name">{u.name}</span>
              </div>
              <div className="convo-bottom">
                <span className={`convo-preview ${u.is_online ? 'online-text' : ''}`}>
                  {lastSeenText(u)}{u.location ? ` · ${u.location}` : ''}
                </span>
              </div>
            </div>
          </Link>
        ))}

        {!loading && q && chats.length === 0 && people.length === 0 && (
          <div className="list-empty"><p>No one matches “{query}”.</p></div>
        )}
      </div>
    </aside>
  )
}
