import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react'
import { api } from '../api/client.js'
import { useAuth } from './AuthContext.jsx'
import { useSocket, useSocketEvent } from './SocketContext.jsx'

const ChatContext = createContext(null)

const TYPING_TTL = 4000
const TYPING_THROTTLE = 2500

const initialState = {
  users: {}, // id -> public user (presence kept up to date)
  conversations: [], // [{ userId, last_message, unread_count }] newest first
  conversationsLoaded: false,
  threads: {}, // userId -> { items, hasMore }
  typing: {}, // userId -> timestamp
}

const partnerOf = (msg, meId) => (msg.sender === meId ? msg.recipient : msg.sender)

function mergeUsers(users, list) {
  const next = { ...users }
  for (const u of list) next[u.id] = { ...next[u.id], ...u }
  return next
}

function reducer(state, action) {
  switch (action.type) {
    case 'users': {
      return { ...state, users: mergeUsers(state.users, action.users) }
    }
    case 'conversations': {
      return {
        ...state,
        users: mergeUsers(state.users, action.list.map((c) => c.user)),
        conversations: action.list.map((c) => ({ userId: c.user.id, last_message: c.last_message, unread_count: c.unread_count })),
        conversationsLoaded: true,
      }
    }
    case 'history': {
      const prev = state.threads[action.userId]
      const items = action.older && prev ? [...action.items, ...prev.items] : action.items
      return { ...state, threads: { ...state.threads, [action.userId]: { items, hasMore: action.hasMore } } }
    }
    case 'resetThreads':
      return { ...state, threads: {} }
    case 'pending': {
      const thread = state.threads[action.userId] || { items: [], hasMore: false }
      return { ...state, threads: { ...state.threads, [action.userId]: { ...thread, items: [...thread.items, action.message] } } }
    }
    case 'failed': {
      const thread = state.threads[action.userId]
      if (!thread) return state
      const items = thread.items.map((m) => (m.client_id === action.clientId ? { ...m, failed: true, pending: false } : m))
      return { ...state, threads: { ...state.threads, [action.userId]: { ...thread, items } } }
    }
    case 'message': {
      const { message, clientId, meId, activeId } = action
      const partner = partnerOf(message, meId)
      const incoming = message.sender !== meId
      const threads = { ...state.threads }
      const thread = threads[partner]
      if (thread) {
        const items = thread.items.filter((m) => m.id !== message.id && !(clientId && m.client_id === clientId))
        threads[partner] = { ...thread, items: [...items, message] }
      }
      const existing = state.conversations.find((c) => c.userId === partner)
      const bump = incoming && partner !== activeId ? 1 : 0
      const convo = { userId: partner, last_message: message, unread_count: (existing?.unread_count || 0) + bump }
      const typing = { ...state.typing }
      if (incoming) delete typing[partner]
      return {
        ...state,
        threads,
        typing,
        conversations: [convo, ...state.conversations.filter((c) => c.userId !== partner)],
      }
    }
    case 'read': {
      const { reader, partner, readAt, meId } = action
      if (reader === meId) {
        return {
          ...state,
          conversations: state.conversations.map((c) => (c.userId === partner ? { ...c, unread_count: 0 } : c)),
        }
      }
      const thread = state.threads[reader]
      if (!thread) return state
      const items = thread.items.map((m) => (m.sender === meId && !m.read_at && m.id ? { ...m, read_at: readAt } : m))
      const conversations = state.conversations.map((c) =>
        c.userId === reader && c.last_message.sender === meId ? { ...c, last_message: { ...c.last_message, read_at: readAt } } : c,
      )
      return { ...state, conversations, threads: { ...state.threads, [reader]: { ...thread, items } } }
    }
    case 'typing':
      return { ...state, typing: { ...state.typing, [action.userId]: Date.now() } }
    case 'typingExpire': {
      const now = Date.now()
      const typing = Object.fromEntries(Object.entries(state.typing).filter(([, t]) => now - t < TYPING_TTL))
      return Object.keys(typing).length === Object.keys(state.typing).length ? state : { ...state, typing }
    }
    case 'presence': {
      const u = state.users[action.userId]
      if (!u) return state
      return { ...state, users: { ...state.users, [u.id]: { ...u, is_online: action.online, last_seen: action.lastSeen ?? u.last_seen } } }
    }
    default:
      return state
  }
}

export function ChatProvider({ children }) {
  const { user: me } = useAuth()
  const { send, status } = useSocket()
  const [state, dispatch] = useReducer(reducer, initialState)
  const activeRef = useRef(null)
  const lastTypingSent = useRef({})
  const fetchingUsers = useRef(new Set())
  const wasConnected = useRef(false)

  const loadConversations = useCallback(async () => {
    const list = await api('/chat/conversations/')
    dispatch({ type: 'conversations', list })
  }, [])

  const ensureUser = useCallback(
    async (userId) => {
      if (state.users[userId] || fetchingUsers.current.has(userId)) return
      fetchingUsers.current.add(userId)
      try {
        const u = await api(`/users/${userId}/`)
        dispatch({ type: 'users', users: [u] })
      } finally {
        fetchingUsers.current.delete(userId)
      }
    },
    [state.users],
  )

  const loadHistory = useCallback(async (userId, older = false) => {
    const thread = older ? state.threads[userId] : null
    const before = older && thread?.items.find((m) => m.id)?.id
    const qs = before ? `?before=${before}` : ''
    const data = await api(`/chat/messages/${userId}/${qs}`)
    dispatch({ type: 'history', userId, items: data.results, hasMore: data.has_more, older })
  }, [state.threads])

  const markRead = useCallback((userId) => send({ type: 'chat.read', user_id: userId }), [send])

  const setActive = useCallback(
    (userId) => {
      activeRef.current = userId
      if (userId) markRead(userId)
    },
    [markRead],
  )

  const sendMessage = useCallback(
    (userId, content) => {
      const clientId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      const message = {
        client_id: clientId, sender: me.id, recipient: userId, content,
        created_at: new Date().toISOString(), read_at: null, pending: true,
      }
      dispatch({ type: 'pending', userId, message })
      if (!send({ type: 'chat.send', to: userId, content, client_id: clientId })) {
        dispatch({ type: 'failed', userId, clientId })
      }
    },
    [me, send],
  )

  const sendTyping = useCallback(
    (userId) => {
      const now = Date.now()
      if (now - (lastTypingSent.current[userId] || 0) < TYPING_THROTTLE) return
      lastTypingSent.current[userId] = now
      send({ type: 'chat.typing', to: userId })
    },
    [send],
  )

  // Real-time events.
  useSocketEvent((e) => {
    switch (e.type) {
      case 'chat.message': {
        const partner = partnerOf(e.message, me.id)
        dispatch({ type: 'message', message: e.message, clientId: e.client_id, meId: me.id, activeId: activeRef.current })
        ensureUser(partner)
        if (e.message.sender === partner && activeRef.current === partner && document.visibilityState === 'visible') {
          markRead(partner)
        }
        break
      }
      case 'chat.read':
        dispatch({ type: 'read', reader: e.reader, partner: e.partner, readAt: e.read_at, meId: me.id })
        break
      case 'chat.typing':
        dispatch({ type: 'typing', userId: e.user_id })
        break
      case 'presence':
        dispatch({ type: 'presence', userId: e.user_id, online: e.online, lastSeen: e.last_seen })
        break
      default:
    }
  })

  // Initial load, and resync after a reconnect (we may have missed events).
  useEffect(() => {
    if (status !== 'connected') return
    if (wasConnected.current) dispatch({ type: 'resetThreads' })
    wasConnected.current = true
    loadConversations().catch(() => {})
    if (activeRef.current) markRead(activeRef.current)
  }, [status, loadConversations, markRead])

  // Mark the open chat read when the tab becomes visible again.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && activeRef.current && markRead(activeRef.current)
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [markRead])

  useEffect(() => {
    const t = setInterval(() => dispatch({ type: 'typingExpire' }), 1000)
    return () => clearInterval(t)
  }, [])

  const totalUnread = state.conversations.reduce((n, c) => n + (c.unread_count || 0), 0)

  const value = useMemo(
    () => ({
      ...state, totalUnread, loadConversations, loadHistory, sendMessage, sendTyping, setActive, ensureUser,
      mergeUsers: (users) => dispatch({ type: 'users', users }),
    }),
    [state, totalUnread, loadConversations, loadHistory, sendMessage, sendTyping, setActive, ensureUser],
  )
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}

export const useChat = () => useContext(ChatContext)
