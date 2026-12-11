import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout.jsx'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import { CallProvider } from './context/CallContext.jsx'
import { ChatProvider } from './context/ChatContext.jsx'
import { SocketProvider } from './context/SocketContext.jsx'
import AuthPage from './pages/AuthPage.jsx'
import CallsPage from './pages/CallsPage.jsx'
import ChatsPage from './pages/ChatsPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import UserPage from './pages/UserPage.jsx'

function AuthedApp() {
  return (
    <SocketProvider>
      <ChatProvider>
        <CallProvider>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<ChatsPage />} />
              <Route path="chat/:userId" element={<ChatsPage />} />
              <Route path="calls" element={<CallsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="users/:userId" element={<UserPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </CallProvider>
      </ChatProvider>
    </SocketProvider>
  )
}

function Gate() {
  const { user, loading } = useAuth()
  if (loading) return <div className="splash"><div className="logo-mark big">V</div></div>
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }
  return <AuthedApp />
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}
