import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useApp } from '../context/AppContext'
import { accountKindLabel } from '../lib/labels'
import { enableNotifications } from '../lib/notify'
import { formatMoney } from '../lib/money'
import { checkForAppUpdate } from '../lib/updateCheck'
import { APP_VERSION } from '../lib/version'

export function SettingsPage() {
  const { data, addAccount, downloadBackup, restoreBackup, resetDemo, updateAccount } = useApp()
  const { session, phoneLabel, logout } = useAuth()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'card' | 'deposit' | 'cash' | 'broker'>('deposit')
  const [status, setStatus] = useState('')

  function onAddAccount(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    addAccount({
      name: name.trim(),
      kind,
      bank: 'other',
      currency: 'RUB',
      balance: 0,
      includeInNetWorth: true,
      reminderDays: kind === 'deposit' ? 30 : 7,
    })
    setName('')
    setAdding(false)
    setStatus('Счёт добавлен')
  }

  return (
    <>
      <header className="page-head">
        <h1>Ещё</h1>
        <span className="pill-tag">v{APP_VERSION}</span>
      </header>

      <section className="section" style={{ marginTop: 0 }}>
        <div className="section-head">
          <h2>Аккаунт</h2>
        </div>
        <div className="sheet">
          {session ? (
            <>
              <div className="balance-label">Вы вошли</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, margin: '6px 0 14px' }}>
                {phoneLabel}
              </div>
              <div className="btn-stack">
                <Link className="btn secondary" to="/auth" style={{ display: 'flex' }}>
                  Профиль
                </Link>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    logout()
                    setStatus('Вы вышли из аккаунта')
                  }}
                >
                  Выйти
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="hint" style={{ marginTop: 0 }}>
                Войдите, чтобы пользоваться своим профилем на этом устройстве.
              </p>
              <div className="btn-row">
                <Link className="btn" to="/auth" style={{ display: 'flex' }}>
                  Войти
                </Link>
                <Link
                  className="btn secondary"
                  to="/auth?mode=register"
                  style={{ display: 'flex' }}
                >
                  Создать
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      <div className="group menu-list" style={{ marginBottom: 16, marginTop: 16 }}>
        <Link className="row" to="/import">
          <div className="row-body">
            <div className="row-title">Импорт</div>
            <div className="row-sub">PDF / CSV выписки</div>
          </div>
          <span className="link-quiet">→</span>
        </Link>
        <button
          type="button"
          className="row"
          onClick={() => {
            void enableNotifications().then((r) => {
              if (r === 'granted') setStatus('Уведомления включены')
              else if (r === 'unsupported') setStatus('Уведомления недоступны в этом браузере')
              else setStatus('Разрешите уведомления в настройках Chrome')
            })
          }}
        >
          <div className="row-body">
            <div className="row-title">Уведомления</div>
            <div className="row-sub">Выписка и новые версии приложения</div>
          </div>
          <span className="link-quiet">→</span>
        </button>
        <button
          type="button"
          className="row"
          onClick={() => {
            setStatus('Проверяю обновления…')
            localStorage.removeItem('svodka-update-snooze')
            void checkForAppUpdate().then((u) => {
              if (!u) {
                setStatus(`У вас актуальная версия v${APP_VERSION}`)
                return
              }
              setStatus(`Доступна v${u.version}`)
              window.dispatchEvent(new CustomEvent('svodka-show-update', { detail: u }))
            })
          }}
        >
          <div className="row-body">
            <div className="row-title">Проверить обновление</div>
            <div className="row-sub">Сейчас v{APP_VERSION}</div>
          </div>
          <span className="link-quiet">→</span>
        </button>
        <a
          className="row"
          href="https://github.com/Romero2207/finance-app/releases/download/apk-latest/svodka.apk"
          rel="noopener"
        >
          <div className="row-body">
            <div className="row-title">Скачать APK</div>
            <div className="row-sub">Releases → apk-latest</div>
          </div>
          <span className="link-quiet">→</span>
        </a>
        <a
          className="row"
          href="https://github.com/Romero2207/finance-app/actions"
          target="_blank"
          rel="noreferrer"
        >
          <div className="row-body">
            <div className="row-title">Сборка GitHub Actions</div>
            <div className="row-sub">Если ссылка ещё не готова — артефакт там</div>
          </div>
          <span className="link-quiet">→</span>
        </a>
      </div>

      <section className="section" style={{ marginTop: 0 }}>
        <div className="section-head">
          <h2>Счета</h2>
          <button type="button" className="link-quiet" onClick={() => setAdding((v) => !v)}>
            {adding ? 'Закрыть' : 'Добавить'}
          </button>
        </div>

        {adding && (
          <form className="sheet" style={{ marginBottom: 12 }} onSubmit={onAddAccount}>
            <div className="grid-2">
              <div className="field">
                <label>Название</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Вклад" />
              </div>
              <div className="field">
                <label>Тип</label>
                <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                  <option value="card">Карта</option>
                  <option value="deposit">Вклад</option>
                  <option value="cash">Наличные</option>
                  <option value="broker">Брокер</option>
                </select>
              </div>
            </div>
            <button className="btn" type="submit">
              Сохранить
            </button>
          </form>
        )}

        <div className="group menu-list">
          {data.accounts.map((a) => (
            <div className="row" key={a.id}>
              <div className="row-body">
                <div className="row-title">{a.name}</div>
                <div className="row-sub">
                  {accountKindLabel(a.kind)} · напоминать{' '}
                  <input
                    style={{
                      width: 40,
                      background: 'transparent',
                      border: 'none',
                      borderBottom: '1px solid var(--line)',
                      color: 'var(--orange)',
                      textAlign: 'center',
                      fontWeight: 700,
                    }}
                    inputMode="numeric"
                    defaultValue={a.reminderDays}
                    onBlur={(e) =>
                      updateAccount(a.id, {
                        reminderDays: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />{' '}
                  дн.
                </div>
              </div>
              <div className="row-amount money">{formatMoney(a.balance)}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Данные</h2>
        </div>
        <div className="btn-stack">
          <button type="button" className="btn" onClick={downloadBackup}>
            Скачать бэкап
          </button>
          <label className="btn secondary" style={{ display: 'flex' }}>
            Восстановить
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                try {
                  restoreBackup(await f.text())
                  setStatus('Восстановлено')
                } catch (err) {
                  setStatus(err instanceof Error ? err.message : 'Ошибка')
                }
              }}
            />
          </label>
        </div>
      </section>

      <section className="section">
        <button
          type="button"
          className="btn danger"
          onClick={() => {
            if (confirm('Сбросить все данные?')) resetDemo()
          }}
        >
          Сбросить данные
        </button>
        {status && <p className="hint">{status}</p>}
      </section>
    </>
  )
}
