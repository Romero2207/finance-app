import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DEMO_SMS_CODE, useAuth } from '../context/AuthContext'
import { loadFirebaseConfig, saveFirebaseConfig, type FirebaseConfig } from '../lib/firebase'

export function AuthPage() {
  const { configured, register, login, user, logout, pullCloud } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register' | 'cloud'>('login')
  const [phone, setPhone] = useState('+7')
  const [password, setPassword] = useState('')
  const [sms, setSms] = useState('')
  const [smsSent, setSmsSent] = useState(false)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const existing = loadFirebaseConfig()
  const [cfg, setCfg] = useState<FirebaseConfig>(
    existing || {
      apiKey: '',
      authDomain: '',
      projectId: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
    },
  )

  async function onLogin(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setStatus('')
    try {
      await login(phone, password)
      setStatus('Вход выполнен — данные подтянутся сами')
      navigate('/')
      window.setTimeout(() => window.location.reload(), 400)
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
        setStatus(`Код отправлен (пока демо: ${DEMO_SMS_CODE}). Позже будет SMS.`)
        setBusy(false)
        return
      }
      await register(phone, password, sms)
      setStatus('Аккаунт создан — можно пользоваться с ПК и телефона')
      navigate('/')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Ошибка')
    } finally {
      setBusy(false)
    }
  }

  function onSaveCloud(e: FormEvent) {
    e.preventDefault()
    if (!cfg.apiKey || !cfg.projectId || !cfg.appId) {
      setStatus('Заполните apiKey, projectId, appId')
      return
    }
    saveFirebaseConfig(cfg)
    setStatus('Firebase сохранён — обновите страницу')
    setTimeout(() => window.location.reload(), 600)
  }

  if (user) {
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
          <p className="hint" style={{ marginTop: 0 }}>
            Вы вошли: {user.email?.replace('@svodka.local', '')}
          </p>
          <div className="btn-stack">
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const cloud = await pullCloud()
                if (!cloud) {
                  setStatus('В облаке пока пусто — данные уйдут при следующем сохранении')
                  return
                }
                localStorage.setItem('svodka-data-v1', JSON.stringify(cloud))
                window.location.reload()
              }}
            >
              Подтянуть из облака
            </button>
            <button type="button" className="btn secondary" onClick={() => void logout()}>
              Выйти
            </button>
          </div>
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
        <h1>Аккаунт</h1>
        <span style={{ width: 40 }} />
      </header>

      <div className="seg orange">
        <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
          Вход
        </button>
        <button
          type="button"
          className={mode === 'register' ? 'active' : ''}
          onClick={() => setMode('register')}
        >
          Создать
        </button>
        <button type="button" className={mode === 'cloud' ? 'active' : ''} onClick={() => setMode('cloud')}>
          Облако
        </button>
      </div>

      {!configured && mode !== 'cloud' && (
        <div className="banner">
          <span>Сначала настройте Firebase</span>
          <button type="button" className="link-quiet" onClick={() => setMode('cloud')}>
            Открыть
          </button>
        </div>
      )}

      {mode === 'login' && (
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
      )}

      {mode === 'register' && (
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
          <p className="hint">
            Сейчас код демо ({DEMO_SMS_CODE}). Настоящее SMS — через Firebase Phone Auth (платные
            SMS после квоты).
          </p>
        </form>
      )}

      {mode === 'cloud' && (
        <form className="sheet" onSubmit={onSaveCloud}>
          <p className="hint" style={{ marginTop: 0 }}>
            Бесплатный Firebase: Authentication → Email/Password + Firestore. Вставьте конфиг веб-приложения.
          </p>
          {(
            [
              ['apiKey', 'apiKey'],
              ['authDomain', 'authDomain'],
              ['projectId', 'projectId'],
              ['storageBucket', 'storageBucket'],
              ['messagingSenderId', 'messagingSenderId'],
              ['appId', 'appId'],
            ] as const
          ).map(([key, label]) => (
            <div className="field" key={key}>
              <label>{label}</label>
              <input
                value={cfg[key]}
                onChange={(e) => setCfg({ ...cfg, [key]: e.target.value })}
                autoComplete="off"
              />
            </div>
          ))}
          <button className="btn" type="submit">
            Сохранить
          </button>
        </form>
      )}

      {status && <p className="hint">{status}</p>}
    </>
  )
}
