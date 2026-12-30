import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useApp } from '../context/AppContext'
import { accountKindLabel } from '../lib/labels'
import { enableNotifications } from '../lib/notify'
import { checkForAppUpdate } from '../lib/updateCheck'
import { APP_VERSION } from '../lib/version'

export function SettingsPage() {
  const { data, addAccount, downloadBackup, restoreBackup, resetDemo, updateAccount, demo, startDemo } = useApp()
  const { session, phoneLabel, logout } = useAuth()
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'card' | 'deposit' | 'cash' | 'broker'>('card')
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
        <h1>Настройки</h1>
        <span className="muted">v{APP_VERSION}</span>
      </header>

      {status && <p className="status" role="status">{status}</p>}

      <section className="section">
        <div className="section-head">
          <h2>Банки и счета</h2>
          <button type="button" className="link-quiet" onClick={() => setAdding((v) => !v)}>
            {adding ? 'Закрыть' : 'Добавить'}
          </button>
        </div>
        {adding && (
          <form className="sheet" style={{ marginBottom: 12 }} onSubmit={onAddAccount}>
            <div className="grid-2">
              <label className="field">
                <span>Название</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Сбер" />
              </label>
              <label className="field">
                <span>Тип</span>
                <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                  <option value="card">Карта</option>
                  <option value="deposit">Вклад</option>
                  <option value="cash">Наличные</option>
                  <option value="broker">Брокер</option>
                </select>
              </label>
            </div>
            <button className="btn" type="submit">Сохранить</button>
          </form>
        )}
        <div className="group">
          {data.accounts.map((a) => (
            <div className="row" key={a.id}>
              <div className="row-body">
                <div className="row-title">{a.name}</div>
                <div className="row-sub">{accountKindLabel(a.kind)}</div>
              </div>
              <label className="remind">
                раз в
                <input
                  inputMode="numeric"
                  defaultValue={a.reminderDays}
                  aria-label={`${a.name}: напоминать раз в сколько дней`}
                  onBlur={(e) => updateAccount(a.id, { reminderDays: Math.max(0, Number(e.target.value) || 0) })}
                />
                дн.
              </label>
            </div>
          ))}
        </div>
        <p className="hint">Справа указано, как часто напоминать о новой выписке. 0 отключает напоминание.</p>
      </section>

      <section className="section">
        <div className="section-head"><h2>Данные</h2></div>
        <div className="sheet">
          <p className="muted" style={{ marginTop: 0 }}>
            Все операции хранятся только на этом устройстве. Время от времени сохраняйте копию.
          </p>
          <div className="btn-row">
            <button type="button" className="btn secondary" disabled={demo} onClick={downloadBackup}>Сохранить копию</button>
            <label className={`btn secondary file-btn${demo ? ' disabled' : ''}`}>
              Восстановить
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                disabled={demo}
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (!f) return
                  try {
                    restoreBackup(await f.text())
                    setStatus('Данные восстановлены')
                  } catch (err) {
                    setStatus(err instanceof Error ? err.message : 'Не получилось прочитать файл')
                  }
                }}
              />
            </label>
          </div>
          {!demo && (
            <div className="settings-links">
              <button type="button" className="link-quiet" onClick={() => { startDemo(); navigate('/') }}>
                Посмотреть пример
              </button>
              <button
                type="button"
                className="link-danger"
                onClick={() => {
                  if (confirm('Удалить все данные на этом устройстве?')) {
                    resetDemo()
                    setStatus('Данные удалены')
                  }
                }}
              >
                Удалить все данные
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>Приложение</h2></div>
        <div className="group">
          <button
            type="button"
            className="row"
            onClick={() => {
              void enableNotifications().then((r) => {
                if (r === 'granted') setStatus('Уведомления включены')
                else if (r === 'unsupported') setStatus('Уведомления недоступны в этом браузере')
                else setStatus('Разрешите уведомления в настройках браузера')
              })
            }}
          >
            <div className="row-body">
              <div className="row-title">Включить уведомления</div>
              <div className="row-sub">Напоминания о выписках и новых версиях</div>
            </div>
          </button>
          <button
            type="button"
            className="row"
            onClick={() => {
              setStatus('Проверяю обновления…')
              localStorage.removeItem('svodka-update-snooze')
              void checkForAppUpdate().then((u) => {
                if (!u) {
                  setStatus(`У вас последняя версия v${APP_VERSION}`)
                  return
                }
                setStatus(`Доступна v${u.version}`)
                window.dispatchEvent(new CustomEvent('svodka-show-update', { detail: u }))
              })
            }}
          >
            <div className="row-body"><div className="row-title">Проверить обновления</div></div>
          </button>
          <a className="row" href="https://github.com/Romero2207/finance-app/releases/download/apk-latest/svodka.apk" rel="noopener">
            <div className="row-body"><div className="row-title">Скачать приложение для Android</div></div>
          </a>
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>Профиль</h2></div>
        <div className="sheet">
          {session ? (
            <>
              <div className="muted">Вы вошли</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 600, margin: '4px 0 14px' }}>{phoneLabel}</div>
              <div className="btn-row">
                <Link className="btn secondary" to="/auth">Профиль</Link>
                <button type="button" className="btn danger" onClick={() => { logout(); setStatus('Вы вышли из профиля') }}>Выйти</button>
              </div>
            </>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 0 }}>Входить необязательно. Профиль хранится на этом устройстве.</p>
              <div className="btn-row">
                <Link className="btn secondary" to="/auth">Войти</Link>
                <Link className="btn secondary" to="/auth?mode=register">Создать</Link>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}
