import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { MonthSwitcher } from '../components/MonthSwitcher'
import { TxIcon } from '../components/TxIcon'
import { useApp } from '../context/AppContext'
import { plural, todayIso } from '../lib/analysis'
import { UNCATEGORIZED } from '../lib/categories'
import { formatMoney, parseAmount } from '../lib/money'
import type { Transaction } from '../types'

const FILTERS = [
  ['all', 'Все'],
  ['expense', 'Расходы'],
  ['income', 'Доходы'],
  ['transfer', 'Переводы себе'],
] as const

function dayLabel(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' })
}

export function TransactionsPage() {
  const { data, month, setCategory, setOwnTransfer, removeTransaction } = useApp()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  // Операции, которым только что назначили статью, остаются на экране до смены фильтра.
  const [kept, setKept] = useState<Set<string>>(new Set())

  const cat = params.get('cat')
  const acc = params.get('acc')
  const cats = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories])
  const accs = useMemo(() => new Map(data.accounts.map((a) => [a.id, a.name])), [data.accounts])

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.transactions
      .filter((t) => {
        if (!t.date.startsWith(month)) return false
        if (acc && t.accountId !== acc) return false
        if (filter !== 'all' && t.type !== filter) return false
        if (cat && !kept.has(t.id)) {
          if (cat === 'none' ? t.type !== 'expense' || (t.categoryId && cats.has(t.categoryId)) : t.categoryId !== cat) return false
        }
        if (q && !`${t.payee} ${cats.get(t.categoryId || '')?.name || ''}`.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => Number(!!b.monthlyTotal) - Number(!!a.monthlyTotal) || b.date.localeCompare(a.date))
  }, [data.transactions, month, acc, cat, filter, query, kept, cats])

  const groups: { key: string; items: Transaction[] }[] = []
  for (const t of list) {
    const key = t.monthlyTotal ? 'total' : t.date.slice(0, 10)
    const last = groups[groups.length - 1]
    if (last?.key === key) last.items.push(t)
    else groups.push({ key, items: [t] })
  }
  const total = list.reduce((s, t) => s + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0)

  function clear(name: string) {
    const next = new URLSearchParams(params)
    next.delete(name)
    setParams(next, { replace: true })
    setKept(new Set())
  }

  function choose(tx: Transaction, id: string) {
    setKept((k) => new Set(k).add(tx.id))
    const n = setCategory(tx.id, id)
    setNote(n ? `Та же статья назначена ещё ${n} ${plural(n, 'похожей операции', 'похожим операциям', 'похожим операциям')}.` : '')
  }

  return (
    <>
      <header className="page-head">
        <h1>Операции</h1>
        <Link className="btn secondary small" to="/transactions/new">+ Операция</Link>
      </header>
      <MonthSwitcher />

      <input className="search" type="search" placeholder="Поиск" aria-label="Поиск по операциям" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="chips wrap filters">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" className={`chip${filter === id ? ' active' : ''}`} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      {(cat || acc) && (
        <div className="chips">
          {cat && (
            <button type="button" className="chip active" onClick={() => clear('cat')}>
              {cats.get(cat)?.name || UNCATEGORIZED} ✕
            </button>
          )}
          {acc && (
            <button type="button" className="chip active" onClick={() => clear('acc')}>
              {accs.get(acc) || 'Счёт'} ✕
            </button>
          )}
        </div>
      )}

      {list.length > 0 && (
        <p className="hint list-sum">
          {list.length} {plural(list.length, 'запись', 'записи', 'записей')}
          {filter !== 'transfer' && <> · итог <span className="money">{formatMoney(total)}</span></>}
        </p>
      )}
      {note && <p className="hint pos" role="status">{note}</p>}
      {!list.length && <div className="card empty">Здесь пока пусто</div>}

      {groups.map((g) => (
        <section key={g.key} className="day">
          <h3>{g.key === 'total' ? 'Итоги, введённые вручную' : dayLabel(g.key)}</h3>
          <div className="group">
            {g.items.map((tx) => {
              const c = cats.get(tx.categoryId || '')
              const transfer = tx.type === 'transfer'
              const incoming = tx.type === 'income' || (transfer && tx.transferKind === 'in')
              const open = openId === tx.id
              const where = tx.toAccountId ? `${accs.get(tx.accountId)} → ${accs.get(tx.toAccountId)}` : accs.get(tx.accountId)
              return (
                <div key={tx.id} className="tx">
                  <button type="button" className="row" aria-expanded={open} onClick={() => { setOpenId(open ? null : tx.id); setNote('') }}>
                    <TxIcon name={c?.name} color={c?.color} type={tx.type} />
                    <div className="row-body">
                      <div className="row-title">{tx.payee || 'Без названия'}</div>
                      <div className="row-sub">
                        {transfer ? 'Между своими счетами' : c?.name || (tx.type === 'income' ? 'Доход' : UNCATEGORIZED)}
                        {where ? ` · ${where}` : ''}
                      </div>
                    </div>
                    <div className={`row-amount money ${transfer ? 'muted-amt' : incoming ? 'pos' : ''}`}>
                      {incoming ? '+' : '−'}{formatMoney(tx.amount)}
                    </div>
                  </button>
                  {open && (
                    <div className="expand">
                      {tx.monthlyTotal ? (
                        <Link className="btn secondary small" to="/totals">Изменить итоги</Link>
                      ) : (
                        <>
                          {!transfer && (
                            <div className="chips wrap">
                              {data.categories.filter((x) => x.kind === tx.type).map((x) => (
                                <button key={x.id} type="button" className={`chip${x.id === tx.categoryId ? ' active' : ''}`} onClick={() => choose(tx, x.id)}>
                                  {x.name}
                                </button>
                              ))}
                            </div>
                          )}
                          <label className="check">
                            <input type="checkbox" checked={transfer} onChange={(e) => { setKept((k) => new Set(k).add(tx.id)); setOwnTransfer(tx.id, e.target.checked) }} />
                            <span>Перевод между своими счетами, не учитывать в итогах</span>
                          </label>
                        </>
                      )}
                      <button type="button" className="link-danger" onClick={() => { if (confirm('Удалить эту запись?')) removeTransaction(tx.id) }}>
                        Удалить
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </>
  )
}

export function NewTransactionPage() {
  const { data, addTransaction, month, setMonth } = useApp()
  const navigate = useNavigate()
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense')
  const [accountId, setAccountId] = useState(data.accounts[0]?.id || '')
  const [toAccountId, setToAccountId] = useState(data.accounts[1]?.id || '')
  const [amount, setAmount] = useState('')
  const [payee, setPayee] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState(todayIso().startsWith(month) ? todayIso() : `${month}-01`)
  const value = Math.abs(parseAmount(amount))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!value || !accountId || !date) return
    const cat = data.categories.find((c) => c.id === categoryId)
    addTransaction({
      date: `${date}T12:00:00`,
      amount: value,
      type,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      transferKind: type === 'transfer' ? 'out' : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId || undefined,
      payee: payee.trim() || (type === 'transfer' ? 'Перевод' : cat?.name || (type === 'income' ? 'Доход' : 'Расход')),
      source: 'manual',
      typeLocked: true,
    })
    setMonth(date.slice(0, 7))
    navigate('/transactions')
  }

  return (
    <>
      <header className="page-head">
        <h1>Новая операция</h1>
        <button type="button" className="link-quiet" onClick={() => navigate(-1)}>Отмена</button>
      </header>
      <form onSubmit={onSubmit}>
        <div className="seg">
          {([['expense', 'Расход'], ['income', 'Доход'], ['transfer', 'Перевод себе']] as const).map(([id, label]) => (
            <button key={id} type="button" className={type === id ? 'active' : ''} onClick={() => { setType(id); setCategoryId('') }}>
              {label}
            </button>
          ))}
        </div>
        <div className="sheet">
          <label className="field">
            <span>Сумма, ₽</span>
            <input className="amount-input" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
          </label>
          <label className="field">
            <span>{type === 'transfer' ? 'Откуда' : 'Банк'}</span>
            <select value={accountId} onChange={(e) => { setAccountId(e.target.value); if (e.target.value === toAccountId) setToAccountId(data.accounts.find((a) => a.id !== e.target.value)?.id || '') }}>
              {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          {type === 'transfer' ? (
            <label className="field">
              <span>Куда</span>
              <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                {data.accounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          ) : (
            <>
              <label className="field">
                <span>Описание</span>
                <input value={payee} onChange={(e) => setPayee(e.target.value)} placeholder={type === 'income' ? 'Зарплата' : 'Пятёрочка'} />
              </label>
              <label className="field">
                <span>Статья</span>
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Определить автоматически</option>
                  {data.categories.filter((c) => c.kind === type).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            </>
          )}
          <label className="field">
            <span>Дата</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        </div>
        <div className="btn-stack">
          <button className="btn" type="submit" disabled={!value}>Сохранить</button>
        </div>
      </form>
    </>
  )
}
