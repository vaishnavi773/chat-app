import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useCall } from '../context/CallContext.jsx'
import { useChat } from '../context/ChatContext.jsx'
import { useSocket } from '../context/SocketContext.jsx'
import Avatar from './Avatar.jsx'
import CallOverlay from './CallOverlay.jsx'
import { ChatIcon, LogoutIcon, PhoneIcon } from './Icons.jsx'

export default function AppLayout() {
  const { user, logout } = useAuth()
  const { totalUnread } = useChat()
  const { status } = useSocket()
  const { notice, dismissNotice } = useCall()
  const location = useLocation()
  const inChat = location.pathname.startsWith('/chat/')

  return (
    <div className={`shell ${inChat ? 'in-chat' : ''}`}>
      <nav className="rail">
        <div className="logo-mark" title="Vibe">V</div>
        <NavLink to="/" className={() => `rail-btn ${location.pathname === '/' || inChat ? 'active' : ''}`} title="Chats">
          <ChatIcon />
          {totalUnread > 0 && <span className="badge">{totalUnread > 99 ? '99+' : totalUnread}</span>}
          <span className="rail-label">Chats</span>
        </NavLink>
        <NavLink to="/calls" className="rail-btn" title="Calls">
          <PhoneIcon />
          <span className="rail-label">Calls</span>
        </NavLink>
        <div className="rail-spacer" />
        <NavLink to="/profile" className="rail-btn rail-me" title="My profile">
          <Avatar user={{ ...user, is_online: status === 'connected' }} size={36} showStatus />
          <span className="rail-label">Me</span>
        </NavLink>
        <button className="rail-btn rail-logout" onClick={logout} title="Log out">
          <LogoutIcon />
        </button>
      </nav>

      <main className="content">
        {status === 'reconnecting' && <div className="conn-banner">Connection lost. Reconnecting…</div>}
        <Outlet />
      </main>

      <CallOverlay />
      {notice && (
        <div className="toast" role="status" onClick={dismissNotice}>
          {notice}
        </div>
      )}
    </div>
  )
}
