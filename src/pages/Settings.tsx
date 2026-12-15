import { useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { accountKindLabel } from '../lib/labels'
import { formatMoney } from '../lib/money'

export function SettingsPage() {
  const { data, addAccount, downloadBackup, restoreBackup, resetDemo, updateAccount } = useApp()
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

  async function requestNotify() {
    if (!('Notification' in window)) {
      setStatus('Уведомления недоступны')
      return
    }
    const perm = await Notification.requestPermission()
    setStatus(perm === 'granted' ? 'Уведомления включены' : 'Отклонено')
  }

  return (
    <>
      <header className="page-head">
        <h1>Ещё</h1>
      </header>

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
          <button type="button" className="btn secondary" onClick={() => void requestNotify()}>
            Уведомления
          </button>
        </div>
      </section>

      {data.rules.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>Правила</h2>
            <span className="pill-tag">{data.rules.length}</span>
          </div>
          <div className="group">
            {data.rules.slice(0, 6).map((r) => {
              const cat = data.categories.find((c) => c.id === r.categoryId)
              return (
                <div className="row" key={r.id}>
                  <div className="row-body">
                    <div className="row-title">{r.pattern}</div>
                    <div className="row-sub">{cat?.name || '—'}</div>
                  </div>
                  <span className="pill-tag">{r.hits}×</span>
                </div>
              )
            })}
          </div>
        </section>
      )}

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
