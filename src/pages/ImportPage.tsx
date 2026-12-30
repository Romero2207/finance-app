import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { monthLabel, plural } from '../lib/analysis'
import { classifyOperation } from '../lib/classify'
import { newId } from '../lib/id'
import { countNewRows, guessBank, monthsWithTotals } from '../lib/importer'
import { formatMoney } from '../lib/money'
import { readStatement, STATEMENT_ACCEPT, takePendingFiles, type Statement } from '../lib/statements'
import type { Account } from '../types'

const NEW = '__new'

interface Item {
  id: string
  name: string
  size: number
  statement?: Statement
  error?: string
  accountId: string
  newName: string
  newBank?: Account['bank']
  replaceTotals: boolean
}

interface Done {
  added: number
  skipped: number
  paired: number
  broker: boolean
  banks: string[]
}

const ops = (n: number) => `${n} ${plural(n, 'операция', 'операции', 'операций')}`
const day = (d: string) => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })

export function ImportPage() {
  const { data, addAccount, importRows, importBrokerTrades, refreshPrices, setMonth } = useApp()
  const [items, setItems] = useState<Item[]>([])
  const [reading, setReading] = useState(0)
  const [drag, setDrag] = useState(false)
  const [done, setDone] = useState<Done | null>(null)
  const accountsRef = useRef(data.accounts)

  const cards = data.accounts.filter((a) => a.kind !== 'broker')

  async function addFiles(files: File[]) {
    if (!files.length) return
    setDone(null)
    setReading((n) => n + files.length)
    for (const file of files) {
      const base = { id: newId(), name: file.name, size: file.size, replaceTotals: true, newName: '' }
      let item: Item
      try {
        const statement = await readStatement(file)
        const accounts = accountsRef.current
        if (statement.kind === 'broker') {
          item = {
            ...base,
            statement,
            accountId: accounts.find((a) => a.kind === 'broker')?.id || NEW,
            newName: 'Т-Инвестиции',
          }
        } else {
          const guess = guessBank(accounts, file.name, statement.head, statement.source)
          item = {
            ...base,
            statement,
            accountId: guess.accountId || (guess.name ? NEW : ''),
            newName: guess.accountId ? '' : guess.name,
            newBank: guess.bank,
          }
        }
      } catch (err) {
        item = { ...base, accountId: '', error: err instanceof Error ? err.message : 'Не получилось прочитать файл.' }
      }
      setItems((prev) => (prev.some((p) => p.name === item.name && p.size === item.size) ? prev : [...prev, item]))
      setReading((n) => n - 1)
    }
  }

  useEffect(() => {
    accountsRef.current = data.accounts
  }, [data.accounts])

  useEffect(() => {
    const files = takePendingFiles()
    if (files.length) void addFiles(files)
  }, [])

  const patch = (id: string, p: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)))
  const remove = (id: string) => setItems((prev) => prev.filter((i) => i.id !== id))

  const ready = items.filter((i) => i.statement)
  const missing = ready.some((i) => {
    if (!i.statement) return false
    if (i.accountId && i.accountId !== NEW) return false
    return !i.newName.trim()
  })

  function save() {
    const res: Done = { added: 0, skipped: 0, paired: 0, broker: false, banks: [] }
    let latest = ''
    const created = new Map<string, string>()

    const resolve = (item: Item, kind: Account['kind']) => {
      if (item.accountId && item.accountId !== NEW) return item.accountId
      const name = item.newName.trim()
      const key = `${kind}:${name.toLowerCase()}`
      const cached = created.get(key)
      if (cached) return cached
      const existing = accountsRef.current.find(
        (a) => a.kind === kind && a.name.toLowerCase() === name.toLowerCase(),
      )
      if (existing) return existing.id
      const id = addAccount({
        name,
        kind,
        bank: item.newBank || 'other',
        currency: 'RUB',
        balance: 0,
        includeInNetWorth: true,
        reminderDays: kind === 'broker' ? 14 : 7,
      })
      created.set(key, id)
      res.banks.push(name)
      accountsRef.current = [...accountsRef.current, { id, name, kind, bank: item.newBank || 'other', currency: 'RUB', balance: 0, includeInNetWorth: true, reminderDays: 7 }]
      return id
    }

    for (const i of ready) {
      const st = i.statement!
      if (st.kind === 'broker') {
        importBrokerTrades(resolve(i, 'broker'), st.report)
        res.broker = true
        continue
      }
      const accountId = resolve(i, 'card')
      const r = importRows(accountId, st.rows, st.source, i.replaceTotals)
      res.added += r.added
      res.skipped += r.skipped
      res.paired += r.pairedTransfers
      for (const row of st.rows) if (row.date.slice(0, 7) > latest) latest = row.date.slice(0, 7)
    }
    if (latest) setMonth(latest)
    if (res.broker) void refreshPrices().catch(() => undefined)
    setItems([])
    setDone(res)
  }

  const picker = (label: string, cls: string) => (
    <label className={`${cls} file-btn`}>
      {label}
      <input
        type="file"
        multiple
        accept={STATEMENT_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          const files = [...(e.target.files || [])]
          e.target.value = ''
          void addFiles(files)
        }}
      />
    </label>
  )

  const bankPicker = (i: Item, broker: boolean) => (
    <div className="grow">
      <label className="sr-only" htmlFor={`acc-${i.id}`}>Банк для {i.name}</label>
      <select
        id={`acc-${i.id}`}
        className={`bank-select${i.accountId ? '' : ' need'}`}
        value={i.accountId}
        onChange={(e) => patch(i.id, { accountId: e.target.value, newName: e.target.value === NEW ? i.newName : '' })}
      >
        <option value="" disabled>Выберите банк</option>
        {(broker ? data.accounts.filter((a) => a.kind === 'broker') : cards).map((a) => (
          <option key={a.id} value={a.id}>{a.name}</option>
        ))}
        <option value={NEW}>{broker ? 'Добавить брокерский счёт' : 'Добавить банк'}</option>
      </select>
      {i.accountId === NEW && (
        <label className="field new-bank">
          <span>{broker ? 'Название счёта' : 'Название банка'}</span>
          <input
            value={i.newName}
            placeholder={broker ? 'Т-Инвестиции' : 'Сбер'}
            onChange={(e) => patch(i.id, { newName: e.target.value })}
          />
        </label>
      )}
      {i.accountId === NEW && i.newName.trim() && (
        <p className="hint">При сохранении появится новый счёт «{i.newName.trim()}».</p>
      )}
      <div className="file-name muted">{i.name}</div>
    </div>
  )

  return (
    <div
      className={drag ? 'drop-active' : undefined}
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        void addFiles([...e.dataTransfer.files])
      }}
    >
      <header className="page-head">
        <h1>{ready.length ? 'Проверьте выписки' : 'Добавить данные'}</h1>
      </header>

      {done && (
        <section className="card done" role="status">
          <h2>
            {done.added
              ? `Добавлено: ${ops(done.added)}`
              : done.broker
                ? 'Портфель обновлён'
                : 'Все эти операции уже были загружены'}
          </h2>
          {done.banks.length > 0 && (
            <p className="hint">
              Добавлен{done.banks.length > 1 ? 'ы' : ''} {done.banks.length > 1 ? 'счета' : 'счёт'}: {done.banks.join(', ')}.
            </p>
          )}
          {done.added > 0 && done.skipped > 0 && <p className="hint">Уже были загружены раньше: {done.skipped}.</p>}
          {done.paired > 0 && (
            <p className="hint">
              Найдено переводов между своими счетами: {done.paired}. В расходы они не попали.
            </p>
          )}
          {done.broker && done.added > 0 && <p className="hint">Портфель тоже обновлён.</p>}
          <div className="btn-stack">
            <Link className="btn" to={done.broker && !done.added ? '/portfolio' : '/'}>
              {done.broker && !done.added ? 'Открыть инвестиции' : 'Посмотреть итоги'}
            </Link>
          </div>
        </section>
      )}

      {items.map((i) => {
        const st = i.statement
        const close = (
          <button type="button" className="icon-btn plain" aria-label={`Убрать ${i.name}`} onClick={() => remove(i.id)}>
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )
        if (!st) {
          return (
            <section className="card file-card error" key={i.id}>
              <div className="card-head">
                <strong className="file-name">{i.name}</strong>
                {close}
              </div>
              <p className="hint">{i.error}</p>
            </section>
          )
        }
        if (st.kind === 'broker') {
          return (
            <section className="card file-card" key={i.id}>
              <div className="card-head">
                {bankPicker(i, true)}
                {close}
              </div>
              <p>
                Бумаг в портфеле: {st.report.positions.length}. Сделок за период: {st.report.trades.length}.
                {st.report.cashRub != null && ` Свободные деньги: ${formatMoney(st.report.cashRub)}.`}
              </p>
            </section>
          )
        }

        const dates = st.rows.map((r) => r.date).sort()
        let inc = 0
        let exp = 0
        for (const r of st.rows) {
          const t = classifyOperation(r.payee, r.amount).type
          if (t === 'income') inc += r.amount
          if (t === 'expense') exp -= r.amount
        }
        const known = i.accountId && i.accountId !== NEW ? i.accountId : ''
        const fresh = known ? countNewRows(data, known, st.rows) : st.rows.length
        const overlap = known && fresh ? monthsWithTotals(data, known, st.rows) : []
        return (
          <section className="card file-card" key={i.id}>
            <div className="card-head">
              {bankPicker(i, false)}
              {close}
            </div>
            <p className="muted">
              {day(dates[0])} – {day(dates[dates.length - 1])} · {ops(st.rows.length)}
            </p>
            <div className="file-sums">
              <div><span className="muted">Пришло</span><strong className="money pos">{formatMoney(inc)}</strong></div>
              <div><span className="muted">Ушло</span><strong className="money">{formatMoney(exp)}</strong></div>
            </div>
            {fresh < st.rows.length && (
              <p className="hint">
                {fresh === 0
                  ? 'Эта выписка уже загружена, повторно ничего не добавится.'
                  : `Новых операций: ${fresh}. Остальные уже загружены.`}
              </p>
            )}
            {overlap.length > 0 && (
              <label className="check">
                <input type="checkbox" checked={i.replaceTotals} onChange={(e) => patch(i.id, { replaceTotals: e.target.checked })} />
                <span>
                  Заменить итоги, введённые вручную за {overlap.map((m) => monthLabel(m).toLowerCase()).join(', ')},
                  чтобы суммы не задвоились
                </span>
              </label>
            )}
            <details>
              <summary>Посмотреть операции</summary>
              <div className="preview">
                {st.rows.slice(0, 50).map((r, k) => (
                  <div className="preview-row" key={k}>
                    <span>{r.payee}</span>
                    <span className={`money${r.amount > 0 ? ' pos' : ''}`}>{formatMoney(r.amount)}</span>
                  </div>
                ))}
                {st.rows.length > 50 && <p className="hint">И ещё {st.rows.length - 50}.</p>}
              </div>
            </details>
          </section>
        )
      })}

      {reading > 0 && <p className="hint" role="status">Читаю файлы…</p>}

      {ready.length > 0 ? (
        <div className="btn-stack">
          {missing && <p className="hint">Выберите банк или укажите название нового.</p>}
          <button type="button" className="btn" disabled={missing || reading > 0} onClick={save}>
            Сохранить
          </button>
          {picker('Добавить ещё выписку', 'btn secondary')}
        </div>
      ) : (
        <>
          <section className="card dropzone">
            <h2>Выписки из банков</h2>
            <p className="muted">
              Можно выбрать несколько файлов сразу. Если банка ещё нет, «Сводка» предложит его добавить.
              Подойдут справка о движении средств Т-Банка, выписка по договору Яндекс Банка, CSV и брокерский отчёт Т-Инвестиций.
            </p>
            {picker(done ? 'Загрузить ещё' : 'Выбрать файлы', done ? 'btn secondary' : 'btn')}
          </section>
          <section className="card">
            <h2>Без выписки</h2>
            <p className="muted">
              Впишите итоги за месяц по каждому банку, как в таблице. Это удобно, если выписка не
              читается.
            </p>
            <div className="btn-stack">
              <Link className="btn secondary" to="/totals">Ввести итоги за месяц</Link>
              <Link className="btn ghost" to="/transactions/new">Добавить одну операцию</Link>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
