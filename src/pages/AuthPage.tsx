import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { DEMO_SMS_CODE, useAuth } from '../context/AuthContext'

export function AuthPage() {
  const { register, login, session, logout, phoneLabel } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'login' | 'register'>(
    params.get('mode') === 'register' ? 'register' : 'login',
  )
  const [phone, setPhone] = useState('+7')
  const [password, setPassword] = useState('')
  const [sms, setSms] = useState('')
  const [smsSent, setSmsSent] = useState(false)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function onLogin(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setStatus('')
    try {
      await login(phone, password)
      navigate('/settings')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Ошибка входа')
    } finally {
      setBusy(false)
    }
  }

  async function onRegister(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setStatus('')
    try {
      if (!smsSent) {
        setSmsSent(true)
        setStatus(`Код: ${DEMO_SMS_CODE} (позже придёт SMS)`)
        setBusy(false)
        return
      }
      await register(phone, password, sms)
      navigate('/settings')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Ошибка')
    } finally {
      setBusy(false)
    }
  }

  if (session) {
    return (
      <>
        <header className="page-head">
          <Link className="icon-btn" to="/settings">
            ←
          </Link>
          <h1>Аккаунт</h1>
          <span style={{ width: 40 }} />
        </header>
        <div className="sheet">
          <div className="balance-label">Вы вошли</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, margin: '8px 0 16px' }}>
            {phoneLabel}
          </div>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              logout()
              setStatus('Вы вышли')
            }}
          >
            Выйти
          </button>
          {status && <p className="hint">{status}</p>}
        </div>
      </>
    )
  }

  return (
    <>
      <header className="page-head">
        <Link className="icon-btn" to="/settings">
          ←
        </Link>
        <h1>{mode === 'login' ? 'Вход' : 'Регистрация'}</h1>
        <span style={{ width: 40 }} />
      </header>

      <div className="seg orange">
        <button
          type="button"
          className={mode === 'login' ? 'active' : ''}
          onClick={() => {
            setMode('login')
            setSmsSent(false)
          }}
        >
          Войти
        </button>
        <button
          type="button"
          className={mode === 'register' ? 'active' : ''}
          onClick={() => {
            setMode('register')
            setSmsSent(false)
          }}
        >
          Создать
        </button>
      </div>

      {mode === 'login' ? (
        <form className="sheet" onSubmit={(e) => void onLogin(e)}>
          <div className="field">
            <label>Телефон</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+79…" required />
          </div>
          <div className="field">
            <label>Пароль</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button className="btn" type="submit" disabled={busy}>
            Войти
          </button>
        </form>
      ) : (
        <form className="sheet" onSubmit={(e) => void onRegister(e)}>
          <div className="field">
            <label>Телефон</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+79…" required />
          </div>
          {smsSent && (
            <div className="field">
              <label>Код из SMS</label>
              <input value={sms} onChange={(e) => setSms(e.target.value)} placeholder="1234" required />
            </div>
          )}
          <div className="field">
            <label>Пароль</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
            />
          </div>
          <button className="btn" type="submit" disabled={busy}>
            {smsSent ? 'Создать аккаунт' : 'Получить код'}
          </button>
          <p className="hint">Пока код для проверки: {DEMO_SMS_CODE}</p>
        </form>
      )}

      {status && <p className="hint">{status}</p>}
    </>
  )
}
