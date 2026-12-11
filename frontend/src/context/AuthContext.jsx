import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, tokenStore } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(tokenStore.get())
  const [loading, setLoading] = useState(Boolean(tokenStore.get()))

  // Restore the session on page load.
  useEffect(() => {
    if (!token) return
    api('/auth/me/')
      .then(setUser)
      .catch(() => {
        tokenStore.clear()
        setToken(null)
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const startSession = useCallback(({ token: t, user: u }) => {
    tokenStore.set(t)
    setToken(t)
    setUser(u)
  }, [])

  const login = useCallback(
    async (username, password) => startSession(await api('/auth/login/', { method: 'POST', body: { username, password } })),
    [startSession],
  )

  const register = useCallback(
    async (data) => startSession(await api('/auth/register/', { method: 'POST', body: data })),
    [startSession],
  )

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout/', { method: 'POST' })
    } catch {
      /* the token may already be invalid */
    }
    tokenStore.clear()
    setToken(null)
    setUser(null)
  }, [])

  const updateProfile = useCallback(async (data) => {
    const isForm = data instanceof FormData
    const updated = await api('/auth/me/', { method: 'PATCH', ...(isForm ? { form: data } : { body: data }) })
    setUser(updated)
    return updated
  }, [])

  const value = useMemo(
    () => ({ user, token, loading, login, register, logout, updateProfile }),
    [user, token, loading, login, register, logout, updateProfile],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
