import { useParams } from 'react-router-dom'
import ChatWindow from '../components/ChatWindow.jsx'
import ConversationList from '../components/ConversationList.jsx'
import { ChatIcon } from '../components/Icons.jsx'

export default function ChatsPage() {
  const { userId } = useParams()
  const activeId = userId ? Number(userId) : null

  return (
    <div className="split">
      <ConversationList activeId={activeId} />
      <section className="pane-main">
        {activeId ? (
          <ChatWindow key={activeId} userId={activeId} />
        ) : (
          <div className="empty-state">
            <div className="empty-icon"><ChatIcon size={36} /></div>
            <h3>Your messages</h3>
            <p>Pick a conversation, or choose someone under People to start chatting.</p>
          </div>
        )}
      </section>
    </div>
  )
}
