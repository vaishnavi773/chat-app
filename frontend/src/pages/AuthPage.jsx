import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { ChatIcon, PhoneIcon, VideoIcon } from '../components/Icons.jsx'

const EMPTY = { username: '', email: '', password: '', display_name: '', gender: '', birth_date: '' }

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login'
  const { login, register } = useAuth()
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setFieldErrors({})
    try {
      if (isLogin) await login(form.username, form.password)
      else {
        const data = { ...form }
        if (!data.birth_date) delete data.birth_date
        await register(data)
      }
    } catch (err) {
      setError(err.message)
      setFieldErrors(err.fields || {})
    } finally {
      setBusy(false)
    }
  }

  const field = (key, label, props = {}) => (
    <label className="field">
      <span>{label}</span>
      <input value={form[key]} onChange={set(key)} className={fieldErrors[key] ? 'invalid' : ''} {...props} />
      {fieldErrors[key] && <small className="field-error">{fieldErrors[key]}</small>}
    </label>
  )

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div className="logo-mark big">V</div>
        <h1>Meet people.<br />Feel the <span className="grad-text">vibe</span>.</h1>
        <p>Chat in real time, then jump straight into a voice or video call, all in one place.</p>
        <ul className="hero-points">
          <li><ChatIcon size={18} /> Real-time messaging with read receipts</li>
          <li><PhoneIcon size={18} /> Crystal-clear voice calls</li>
          <li><VideoIcon size={18} /> Face-to-face HD video calls</li>
        </ul>
      </section>

      <section className="auth-card-wrap">
        <form className="card auth-card" onSubmit={submit} noValidate>
          <h2>{isLogin ? 'Welcome back' : 'Create your account'}</h2>
          <p className="muted">{isLogin ? 'Log in to continue to Vibe.' : 'It takes less than a minute.'}</p>

          {error && <div className="form-error">{error}</div>}

          {isLogin ? (
            <>
              {field('username', 'Username or email', { autoComplete: 'username', required: true, autoFocus: true })}
              {field('password', 'Password', { type: 'password', autoComplete: 'current-password', required: true })}
            </>
          ) : (
            <>
              {field('display_name', 'Your name', { required: true, autoFocus: true, maxLength: 60 })}
              <div className="row-2">
                {field('username', 'Username', { autoComplete: 'username', required: true })}
                {field('email', 'Email', { type: 'email', autoComplete: 'email', required: true })}
              </div>
              {field('password', 'Password', { type: 'password', autoComplete: 'new-password', required: true, minLength: 8 })}
              <div className="row-2">
                <label className="field">
                  <span>Gender</span>
                  <select value={form.gender} onChange={set('gender')}>
                    <option value="">Prefer not to say</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                {field('birth_date', 'Birthday', { type: 'date' })}
              </div>
            </>
          )}

          <button className="btn primary block" disabled={busy}>
            {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Sign up'}
          </button>

          <p className="switch-auth">
            {isLogin ? (
              <>New here? <Link to="/register">Create an account</Link></>
            ) : (
              <>Already have an account? <Link to="/login">Log in</Link></>
            )}
          </p>
        </form>
      </section>
    </div>
  )
}
