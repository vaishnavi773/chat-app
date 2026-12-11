import { useEffect, useRef, useState } from 'react'
import { useCall } from '../context/CallContext.jsx'
import { formatDuration } from '../utils/format.js'
import Avatar from './Avatar.jsx'
import { HangupIcon, MicIcon, MicOffIcon, PhoneIcon, VideoIcon, VideoOffIcon } from './Icons.jsx'

function Media({ stream, kind = 'video', muted = false, className }) {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream || null
  }, [stream])
  if (kind === 'audio') return <audio ref={ref} autoPlay />
  return <video ref={ref} className={className} autoPlay playsInline muted={muted} />
}

function useElapsed(startedAt) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!startedAt) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [startedAt])
  return startedAt ? (now - startedAt) / 1000 : 0
}

function IncomingCall({ call, accept, hangup }) {
  const isVideo = call.callType === 'video'
  return (
    <div className="call-backdrop">
      <div className="incoming-card" role="alertdialog" aria-label="Incoming call">
        <div className="pulse-ring"><Avatar user={call.peer} size={104} /></div>
        <h3>{call.peer.name}</h3>
        <p className="muted">Incoming {isVideo ? 'video' : 'voice'} call…</p>
        <div className="incoming-actions">
          <div className="labeled">
            <button className="call-btn danger" onClick={hangup} aria-label="Decline"><HangupIcon /></button>
            <span>Decline</span>
          </div>
          <div className="labeled">
            <button className="call-btn success wiggle" onClick={accept} aria-label="Accept">{isVideo ? <VideoIcon /> : <PhoneIcon />}</button>
            <span>Accept</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function CallOverlay() {
  const { call, accept, hangup, toggleMute, toggleCamera } = useCall()
  const elapsed = useElapsed(call.status === 'active' ? call.startedAt : null)

  if (call.status === 'idle') return null
  if (call.status === 'incoming') return <IncomingCall call={call} accept={accept} hangup={hangup} />

  const isVideo = call.callType === 'video'
  const remoteVideoLive = isVideo && call.status === 'active' && call.remoteStream
  const statusText = {
    outgoing: call.callId ? 'Ringing…' : 'Calling…',
    connecting: 'Connecting…',
    active: call.reconnecting ? 'Reconnecting…' : formatDuration(elapsed),
  }[call.status]

  return (
    <div className={`call-screen ${isVideo ? 'video' : 'audio'}`}>
      {/* Remote media. Audio-only calls still need an element to play sound. */}
      {isVideo ? (
        <Media stream={call.remoteStream} className={`remote-video ${remoteVideoLive ? 'live' : ''}`} />
      ) : (
        <Media stream={call.remoteStream} kind="audio" />
      )}

      {/* Before the remote video arrives, show our own camera full-screen. */}
      {isVideo && !remoteVideoLive && call.localStream && !call.cameraOff && (
        <Media stream={call.localStream} muted className="remote-video live mirrored preview-bg" />
      )}

      <div className={`call-center ${remoteVideoLive ? 'hidden' : ''}`}>
        <div className={call.status === 'active' ? '' : 'pulse-ring'}><Avatar user={call.peer} size={128} /></div>
        <h2>{call.peer.name}</h2>
        <p className="call-status">{statusText}</p>
      </div>

      {remoteVideoLive && (
        <div className="call-topbar">
          <strong>{call.peer.name}</strong>
          <span>{statusText}</span>
        </div>
      )}

      {isVideo && remoteVideoLive && call.localStream && (
        <div className={`local-pip ${call.cameraOff ? 'off' : ''}`}>
          {call.cameraOff ? <VideoOffIcon /> : <Media stream={call.localStream} muted className="mirrored" />}
        </div>
      )}

      <div className="call-controls">
        <button className={`call-btn ${call.muted ? 'toggled' : 'glass'}`} onClick={toggleMute} aria-label={call.muted ? 'Unmute' : 'Mute'}
          disabled={!call.localStream}>
          {call.muted ? <MicOffIcon /> : <MicIcon />}
        </button>
        {isVideo && (
          <button className={`call-btn ${call.cameraOff ? 'toggled' : 'glass'}`} onClick={toggleCamera} aria-label="Toggle camera"
            disabled={!call.localStream}>
            {call.cameraOff ? <VideoOffIcon /> : <VideoIcon />}
          </button>
        )}
        <button className="call-btn danger" onClick={hangup} aria-label="End call"><HangupIcon /></button>
      </div>
    </div>
  )
}
