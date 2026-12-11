import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client.js'
import { startTone } from '../utils/tones.js'
import { useSocket, useSocketEvent } from './SocketContext.jsx'

/*
 * Call state machine (one call at a time per tab):
 *
 *   idle ──startCall──▶ outgoing ──call.accepted──▶ connecting ──WebRTC connected──▶ active
 *   idle ──call.incoming──▶ incoming ──accept──▶ connecting ──▶ active
 *   any state ──hangup / reject / remote end / failure──▶ idle
 *
 * Signaling (who's calling, accept/reject, SDP and ICE) goes over the WebSocket;
 * audio and video flow browser-to-browser over WebRTC.
 */

const CallContext = createContext(null)

const RING_TIMEOUT_MS = 30000
const DEFAULT_ICE = [{ urls: 'stun:stun.l.google.com:19302' }]
const IDLE = { status: 'idle' }

function mediaErrorMessage(err) {
  if (!navigator.mediaDevices) return 'Camera and microphone need HTTPS (or localhost).'
  if (err?.name === 'NotAllowedError') return 'Permission to use the microphone or camera was denied.'
  if (err?.name === 'NotFoundError') return 'No microphone or camera was found.'
  if (err?.name === 'NotReadableError') return 'Your camera or microphone is being used by another app.'
  return 'Could not access the microphone or camera.'
}

async function getMedia(callType) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('insecure')
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: callType === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
  })
}

export function CallProvider({ children }) {
  const { send, status: socketStatus } = useSocket()
  const [call, setCall] = useState(IDLE)
  const [notice, setNotice] = useState(null)

  const callRef = useRef(IDLE)
  const pcRef = useRef(null)
  const localRef = useRef(null)
  const pendingIce = useRef([])
  const iceServers = useRef(DEFAULT_ICE)
  const stopToneRef = useRef(null)
  const ringTimer = useRef(null)
  const noticeTimer = useRef(null)
  const signalChain = useRef(Promise.resolve())

  // Keep a ref in sync so socket handlers always see the current call.
  const setCallState = useCallback((next) => {
    callRef.current = next
    setCall(next)
  }, [])
  const patch = useCallback((p) => setCallState({ ...callRef.current, ...p }), [setCallState])

  useEffect(() => {
    api('/config/').then((c) => c?.ice_servers?.length && (iceServers.current = c.ice_servers)).catch(() => {})
  }, [])

  const showNotice = useCallback((text) => {
    clearTimeout(noticeTimer.current)
    setNotice(text)
    noticeTimer.current = setTimeout(() => setNotice(null), 3500)
  }, [])

  const playTone = useCallback((kind) => {
    stopToneRef.current?.()
    stopToneRef.current = startTone(kind)
  }, [])

  const stopTone = useCallback(() => {
    stopToneRef.current?.()
    stopToneRef.current = null
  }, [])

  /** Tear everything down and return to idle, optionally telling the user why. */
  const cleanup = useCallback(
    (message) => {
      stopTone()
      clearTimeout(ringTimer.current)
      localRef.current?.getTracks().forEach((t) => t.stop())
      localRef.current = null
      if (pcRef.current) {
        pcRef.current.onicecandidate = pcRef.current.ontrack = pcRef.current.onconnectionstatechange = null
        pcRef.current.close()
      }
      pcRef.current = null
      pendingIce.current = []
      setCallState(IDLE)
      if (message) showNotice(message)
    },
    [setCallState, showNotice, stopTone],
  )

  const sendSignal = useCallback(
    (signal) => send({ type: 'call.signal', call_id: callRef.current.callId, signal }),
    [send],
  )

  const createPeer = useCallback(() => {
    const pc = new RTCPeerConnection({ iceServers: iceServers.current })
    localRef.current.getTracks().forEach((track) => pc.addTrack(track, localRef.current))
    pc.onicecandidate = (e) => e.candidate && sendSignal({ candidate: e.candidate.toJSON() })
    pc.ontrack = (e) => patch({ remoteStream: e.streams[0] || new MediaStream([e.track]) })
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState
      if (state === 'connected') {
        stopTone()
        patch({ status: 'active', reconnecting: false, startedAt: callRef.current.startedAt || Date.now() })
      } else if (state === 'disconnected') {
        patch({ reconnecting: true })
      } else if (state === 'failed') {
        send({ type: 'call.end', call_id: callRef.current.callId })
        cleanup('Call connection failed. A TURN server may be needed on this network.')
      }
    }
    pcRef.current = pc
    return pc
  }, [cleanup, patch, send, sendSignal, stopTone])

  // ---------------------------------------------------------------- actions
  const startCall = useCallback(
    async (peer, callType) => {
      if (callRef.current.status !== 'idle') return
      setCallState({ status: 'outgoing', direction: 'outgoing', peer, callType, callId: null, muted: false, cameraOff: false })
      let stream
      try {
        stream = await getMedia(callType)
      } catch (err) {
        cleanup(mediaErrorMessage(err))
        return
      }
      if (callRef.current.status !== 'outgoing') {
        stream.getTracks().forEach((t) => t.stop()) // cancelled while the permission prompt was open
        return
      }
      localRef.current = stream
      patch({ localStream: stream })
      if (!send({ type: 'call.invite', to: peer.id, call_type: callType })) cleanup("You're offline. Check your connection.")
    },
    [cleanup, patch, send, setCallState],
  )

  const accept = useCallback(async () => {
    const current = callRef.current
    if (current.status !== 'incoming') return
    stopTone()
    patch({ status: 'connecting' })
    let stream
    try {
      stream = await getMedia(current.callType)
    } catch (err) {
      send({ type: 'call.reject', call_id: current.callId })
      cleanup(mediaErrorMessage(err))
      return
    }
    if (callRef.current.callId !== current.callId || callRef.current.status !== 'connecting') {
      stream.getTracks().forEach((t) => t.stop()) // caller hung up meanwhile
      return
    }
    localRef.current = stream
    patch({ localStream: stream })
    createPeer() // ready before the caller's offer can arrive
    send({ type: 'call.accept', call_id: current.callId })
  }, [cleanup, createPeer, patch, send, stopTone])

  const hangup = useCallback(() => {
    const { status, callId } = callRef.current
    if (status === 'idle') return
    if (status === 'incoming') {
      send({ type: 'call.reject', call_id: callId })
      cleanup()
    } else if (status === 'outgoing') {
      if (callId) send({ type: 'call.cancel', call_id: callId })
      cleanup('Call cancelled')
    } else {
      send({ type: 'call.end', call_id: callId })
      cleanup('Call ended')
    }
  }, [cleanup, send])

  const toggleMute = useCallback(() => {
    const muted = !callRef.current.muted
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !muted))
    patch({ muted })
  }, [patch])

  const toggleCamera = useCallback(() => {
    const cameraOff = !callRef.current.cameraOff
    localRef.current?.getVideoTracks().forEach((t) => (t.enabled = !cameraOff))
    patch({ cameraOff })
  }, [patch])

  // ---------------------------------------------------------------- signaling
  const handleSignal = useCallback(
    async ({ sdp, candidate }) => {
      const pc = pcRef.current
      if (!pc) return
      if (sdp) {
        await pc.setRemoteDescription(sdp)
        for (const c of pendingIce.current.splice(0)) await pc.addIceCandidate(c).catch(() => {})
        if (sdp.type === 'offer') {
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          sendSignal({ sdp: { type: answer.type, sdp: answer.sdp } })
        }
      } else if (candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(candidate).catch(() => {})
        else pendingIce.current.push(candidate)
      }
    },
    [sendSignal],
  )

  useSocketEvent((e) => {
    const current = callRef.current
    const sameCall = e.call_id && e.call_id === current.callId
    const name = current.peer?.name || 'They'

    switch (e.type) {
      case 'call.incoming':
        if (current.status !== 'idle') return // server prevents this; be defensive
        setCallState({
          status: 'incoming', direction: 'incoming', callId: e.call_id, callType: e.call_type,
          peer: e.caller, muted: false, cameraOff: false,
        })
        playTone('ring')
        break

      case 'call.ringing':
        if (current.status !== 'outgoing') {
          send({ type: 'call.cancel', call_id: e.call_id }) // we hung up before the server answered
          return
        }
        patch({ callId: e.call_id })
        playTone('ringback')
        ringTimer.current = setTimeout(() => {
          send({ type: 'call.cancel', call_id: e.call_id })
          cleanup(`${name} didn't answer`)
        }, RING_TIMEOUT_MS)
        break

      case 'call.accepted':
        if (!sameCall) return
        clearTimeout(ringTimer.current)
        stopTone()
        patch({ status: 'connecting' })
        signalChain.current = signalChain.current.then(async () => {
          const pc = createPeer()
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          sendSignal({ sdp: { type: offer.type, sdp: offer.sdp } })
        }).catch((err) => {
          console.error(err)
          send({ type: 'call.end', call_id: e.call_id })
          cleanup('Could not start the call.')
        })
        break

      case 'call.signal':
        if (!sameCall) return
        signalChain.current = signalChain.current.then(() => handleSignal(e.signal || {})).catch((err) => console.error('signal', err))
        break

      case 'call.rejected':
        if (sameCall) cleanup(`${name} declined the call`)
        break
      case 'call.busy':
        if (current.status === 'outgoing') cleanup(`${name} is on another call`)
        break
      case 'call.unavailable':
        if (current.status === 'outgoing') cleanup(`${name} is offline right now`)
        break
      case 'call.cancelled':
        if (sameCall) cleanup(`Missed call from ${name}`)
        break
      case 'call.dismissed': // answered or declined in another tab
        if (sameCall && current.status === 'incoming') cleanup()
        break
      case 'call.ended':
        if (sameCall) cleanup(e.reason === 'unavailable' ? `${name} is unavailable` : 'Call ended')
        break
      case 'error':
        if (e.event?.startsWith('call.') && current.status === 'outgoing' && !current.callId) cleanup(e.message)
        break
      default:
    }
  })

  // The server ends our calls if the socket drops, so mirror that locally.
  useEffect(() => {
    if (socketStatus === 'reconnecting' && callRef.current.status !== 'idle') cleanup('Connection lost')
  }, [socketStatus, cleanup])

  useEffect(() => () => cleanup(), [cleanup])

  const value = useMemo(
    () => ({ call, notice, startCall, accept, hangup, toggleMute, toggleCamera, dismissNotice: () => setNotice(null) }),
    [call, notice, startCall, accept, hangup, toggleMute, toggleCamera],
  )
  return <CallContext.Provider value={value}>{children}</CallContext.Provider>
}

export const useCall = () => useContext(CallContext)
