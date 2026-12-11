import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from './AuthContext.jsx'

const SocketContext = createContext(null)

/**
 * One WebSocket per tab carries chat, presence and call signaling.
 * It reconnects automatically with exponential backoff.
 * Components subscribe to events with `subscribe(handler)`.
 */
export function SocketProvider({ children }) {
  const { token, logout } = useAuth()
  const [status, setStatus] = useState('connecting') // connecting | connected | reconnecting
  const wsRef = useRef(null)
  const listeners = useRef(new Set())

  useEffect(() => {
    if (!token) return
    let attempt = 0
    let timer
    let stopped = false

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      const ws = new WebSocket(`${proto}://${location.host}/ws/?token=${encodeURIComponent(token)}`)
      wsRef.current = ws
      ws.onopen = () => {
        attempt = 0
        setStatus('connected')
      }
      ws.onmessage = (e) => {
        let event
        try {
          event = JSON.parse(e.data)
        } catch {
          return
        }
        if (event.type === 'error') console.warn('[socket]', event.message, event.event || '')
        listeners.current.forEach((fn) => fn(event))
      }
      ws.onclose = (e) => {
        if (stopped) return
        if (e.code === 4401) {
          logout()
          return
        }
        setStatus('reconnecting')
        const delay = Math.min(1000 * 2 ** attempt++, 15000)
        timer = setTimeout(connect, delay)
      }
    }

    connect()
    return () => {
      stopped = true
      clearTimeout(timer)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [token, logout])

  const send = useCallback((event) => {
    const ws = wsRef.current
    if (ws?.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify(event))
    return true
  }, [])

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn)
    return () => listeners.current.delete(fn)
  }, [])

  const value = useMemo(() => ({ status, send, subscribe }), [status, send, subscribe])
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
}

export const useSocket = () => useContext(SocketContext)

/** Subscribe to socket events for the lifetime of a component. */
export function useSocketEvent(handler) {
  const { subscribe } = useSocket()
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => subscribe((e) => ref.current(e)), [subscribe])
}
