import { useEffect, useRef, useState } from 'react'
import Avatar from '../components/Avatar.jsx'
import { CameraIcon, XIcon } from '../components/Icons.jsx'
import { useAuth } from '../context/AuthContext.jsx'

const SUGGESTED = ['Travel', 'Music', 'Movies', 'Fitness', 'Cooking', 'Gaming', 'Books', 'Art', 'Photography', 'Dance', 'Coffee', 'Hiking']

function toForm(user) {
  return {
    display_name: user.display_name || '',
    email: user.email || '',
    bio: user.bio || '',
    gender: user.gender || '',
    birth_date: user.birth_date || '',
    location: user.location || '',
    interests: user.interests || [],
  }
}

export default function ProfilePage() {
  const { user, updateProfile } = useAuth()
  const [form, setForm] = useState(() => toForm(user))
  const [interest, setInterest] = useState('')
  const [preview, setPreview] = useState(null)
  const [file, setFile] = useState(null)
  const [removeAvatar, setRemoveAvatar] = useState(false)
  const [state, setState] = useState({ busy: false, error: null, fields: {}, saved: false })
  const fileRef = useRef(null)

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const addInterest = (value) => {
    const v = value.trim()
    if (!v || form.interests.length >= 10 || form.interests.some((i) => i.toLowerCase() === v.toLowerCase())) return
    setForm((f) => ({ ...f, interests: [...f.interests, v] }))
    setInterest('')
  }
  const removeInterest = (v) => setForm((f) => ({ ...f, interests: f.interests.filter((i) => i !== v) }))

  const pickFile = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 3 * 1024 * 1024) {
      setState((s) => ({ ...s, error: 'Image must be smaller than 3 MB.' }))
      return
    }
    setFile(f)
    setRemoveAvatar(false)
    setPreview(URL.createObjectURL(f))
  }

  const submit = async (e) => {
    e.preventDefault()
    setState({ busy: true, error: null, fields: {}, saved: false })
    const data = new FormData()
    for (const [k, v] of Object.entries(form)) data.append(k, k === 'interests' ? JSON.stringify(v) : v)
    if (file) data.append('avatar_upload', file)
    if (removeAvatar) data.append('remove_avatar', 'true')
    try {
      const updated = await updateProfile(data)
      setForm(toForm(updated))
      setFile(null)
      setPreview(null)
      setRemoveAvatar(false)
      setState({ busy: false, error: null, fields: {}, saved: true })
      setTimeout(() => setState((s) => ({ ...s, saved: false })), 2500)
    } catch (err) {
      setState({ busy: false, error: err.message, fields: err.fields || {}, saved: false })
    }
  }

  const shownUser = { ...user, avatar: removeAvatar ? null : preview || user.avatar, name: form.display_name || user.username }

  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <h2>My profile</h2>
          <p className="muted">This is how other people see you.</p>
        </div>
      </header>

      <form className="card profile-form" onSubmit={submit}>
        <div className="avatar-edit">
          <Avatar user={shownUser} size={112} />
          <div className="avatar-edit-actions">
            <button type="button" className="btn soft small" onClick={() => fileRef.current.click()}><CameraIcon size={16} /> Change photo</button>
            {(user.avatar || preview) && !removeAvatar && (
              <button type="button" className="btn ghost small" onClick={() => { setRemoveAvatar(true); setFile(null); setPreview(null) }}>Remove</button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickFile} />
          </div>
          <div className="muted small">@{user.username}</div>
        </div>

        {state.error && <div className="form-error">{state.error}</div>}

        <div className="row-2">
          <label className="field">
            <span>Display name</span>
            <input value={form.display_name} onChange={set('display_name')} maxLength={60} required />
          </label>
          <label className="field">
            <span>Email</span>
            <input type="email" value={form.email} onChange={set('email')} className={state.fields.email ? 'invalid' : ''} required />
            {state.fields.email && <small className="field-error">{state.fields.email}</small>}
          </label>
        </div>

        <label className="field">
          <span>Bio</span>
          <textarea rows={3} value={form.bio} onChange={set('bio')} maxLength={500} placeholder="Tell people a little about yourself" />
          <small className="muted counter">{form.bio.length}/500</small>
        </label>

        <div className="row-3">
          <label className="field">
            <span>Gender</span>
            <select value={form.gender} onChange={set('gender')}>
              <option value="">Prefer not to say</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="field">
            <span>Birthday</span>
            <input type="date" value={form.birth_date} onChange={set('birth_date')} />
            {state.fields.birth_date && <small className="field-error">{state.fields.birth_date}</small>}
          </label>
          <label className="field">
            <span>City</span>
            <input value={form.location} onChange={set('location')} maxLength={80} placeholder="e.g. Kochi" />
          </label>
        </div>

        <div className="field">
          <span>Interests <small className="muted">({form.interests.length}/10)</small></span>
          <div className="tags editable">
            {form.interests.map((t) => (
              <span key={t} className="tag">{t}<button type="button" onClick={() => removeInterest(t)} aria-label={`Remove ${t}`}><XIcon size={12} /></button></span>
            ))}
            <input
              value={interest}
              onChange={(e) => setInterest(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addInterest(interest) } }}
              placeholder="Add an interest and press Enter"
              maxLength={30}
            />
          </div>
          <div className="suggestions">
            {SUGGESTED.filter((s) => !form.interests.includes(s)).slice(0, 8).map((s) => (
              <button type="button" key={s} className="chip small" onClick={() => addInterest(s)}>+ {s}</button>
            ))}
          </div>
        </div>

        <div className="form-actions">
          {state.saved && <span className="saved">✓ Saved</span>}
          <button className="btn primary" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  )
}
