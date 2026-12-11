// Ringtones synthesised with the Web Audio API, so there are no audio files.
let ctx

function audio() {
  const Ctor = window.AudioContext || window.webkitAudioContext
  if (!Ctor) return null
  ctx = ctx || new Ctor()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function beep(c, freqs, start, duration, volume) {
  const gain = c.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(volume, start + 0.02)
  gain.gain.setValueAtTime(volume, start + duration - 0.05)
  gain.gain.linearRampToValueAtTime(0, start + duration)
  gain.connect(c.destination)
  for (const f of freqs) {
    const osc = c.createOscillator()
    osc.frequency.value = f
    osc.connect(gain)
    osc.start(start)
    osc.stop(start + duration)
  }
}

/**
 * Start a repeating tone and return a function that stops it.
 * 'ring' is the incoming-call melody; 'ringback' is what the caller hears.
 */
export function startTone(kind) {
  const c = audio()
  if (!c) return () => {}
  const play = () => {
    const t = c.currentTime
    if (kind === 'ring') {
      beep(c, [880], t, 0.3, 0.12)
      beep(c, [660], t + 0.4, 0.3, 0.12)
    } else {
      beep(c, [440, 480], t, 1.5, 0.05)
    }
  }
  play()
  const id = setInterval(play, kind === 'ring' ? 2000 : 4000)
  return () => clearInterval(id)
}
