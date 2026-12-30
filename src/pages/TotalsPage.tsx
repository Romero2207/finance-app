import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { MonthSwitcher } from '../components/MonthSwitcher'
import { useApp } from '../context/AppContext'
import type { ManualTotal } from '../lib/importer'
import { formatMoney, parseAmount } from '../lib/money'

interface Draft {
  income: string
  expense: string
  split: boolean
  parts: Record<string, string>
}

const str = (n: number) => (n ? String(Math.round(n * 100) / 100) : '')
const num = (s?: string) => Math.max(0, parseAmount(s || ''))

export function TotalsPage() {
  const { month } = useApp()
  return (
    <>
      <header className="page-head">
        <h1>Итоги за месяц</h1>
      </header>
      <MonthSwitcher />
      <p className="muted intro">
        Впишите, сколько пришло и ушло в каждом банке. Переводы между своими счетами сюда не
        включайте.
      </p>
      <TotalsForm key={month} />
    </>
  )
}

function TotalsForm() {
  const { data, month, saveManualTotals } = useApp()
  const navigate = useNavigate()
  const accounts = data.accounts.filter((a) => a.kind !== 'broker')
  const cats = data.categories.filter((c) => c.kind === 'expense')
  const monthTx = data.transactions.filter((t) => t.date.startsWith(month))

  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const out: Record<string, Draft> = {}
    for (const a of accounts) {
      const mine = monthTx.filter((t) => t.monthlyTotal && t.accountId === a.id)
      const sum = (type: string) => mine.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0)
      const parts: Record<string, string> = {}
      for (const t of mine) if (t.type === 'expense' && t.categoryId) parts[t.categoryId] = str(t.amount)
      out[a.id] = { income: str(sum('income')), expense: str(sum('expense')), split: Object.keys(parts).length > 0, parts }
    }
    return out
  })

  const upd = (id: string, p: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...p } }))
  const partsSum = (d: Draft) => (d.split ? Object.values(d.parts).reduce((s, v) => s + num(v), 0) : 0)
  const expenseOf = (d: Draft) => Math.max(num(d.expense), partsSum(d))

  const detailed = (id: string) =>
    monthTx.filter((t) => !t.monthlyTotal && t.accountId === id && t.type !== 'transfer')
  const locked = (id: string) =>
    detailed(id).length > 0 && !monthTx.some((t) => t.monthlyTotal && t.accountId === id)

  const editable = accounts.filter((a) => !locked(a.id))
  const totalIn = editable.reduce((s, a) => s + num(drafts[a.id]?.income), 0)
  const totalOut = editable.reduce((s, a) => s + (drafts[a.id] ? expenseOf(drafts[a.id]) : 0), 0)
  const hadTotals = monthTx.some((t) => t.monthlyTotal)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const totals: ManualTotal[] = []
    for (const a of editable) {
      const d = drafts[a.id]
      if (!d) continue
      totals.push({ accountId: a.id, type: 'income', amount: num(d.income) })
      if (d.split) {
        for (const [categoryId, v] of Object.entries(d.parts)) {
          totals.push({ accountId: a.id, type: 'expense', amount: num(v), categoryId })
        }
      }
      totals.push({ accountId: a.id, type: 'expense', amount: expenseOf(d) - partsSum(d) })
    }
    saveManualTotals(month, totals)
    navigate('/')
  }

  return (
    <form onSubmit={onSubmit}>
      {accounts.map((a) => {
        const d = drafts[a.id]
        if (!d) return null
        if (locked(a.id)) {
          const list = detailed(a.id)
          const sum = (type: string) => list.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0)
          return (
            <section className="card" key={a.id}>
              <h2>{a.name}</h2>
              <p className="muted">
                Уже посчитано по операциям: пришло {formatMoney(sum('income'))}, ушло {formatMoney(sum('expense'))}.
              </p>
            </section>
          )
        }
        const rest = expenseOf(d) - partsSum(d)
        return (
          <section className="card" key={a.id}>
            <h2>{a.name}</h2>
            <div className="grid-2">
              <label className="field">
                <span>Пришло, ₽</span>
                <input inputMode="decimal" placeholder="0" aria-label={`${a.name}: пришло`} value={d.income} onChange={(e) => upd(a.id, { income: e.target.value })} />
              </label>
              <label className="field">
                <span>Ушло, ₽</span>
                <input inputMode="decimal" placeholder={str(partsSum(d)) || '0'} aria-label={`${a.name}: ушло`} value={d.expense} onChange={(e) => upd(a.id, { expense: e.target.value })} />
              </label>
            </div>
            <button type="button" className="link-quiet" onClick={() => upd(a.id, { split: !d.split, expense: d.split ? str(expenseOf(d)) : d.expense })}>
              {d.split ? 'Убрать разбивку по статьям' : 'Разбить расходы по статьям'}
            </button>
            {d.split && (
              <div className="split">
                {cats.map((c) => (
                  <label key={c.id}>
                    <span><i style={{ background: c.color }} />{c.name}</span>
                    <input inputMode="decimal" placeholder="0" value={d.parts[c.id] || ''} onChange={(e) => upd(a.id, { parts: { ...d.parts, [c.id]: e.target.value } })} />
                  </label>
                ))}
                <p className="hint">
                  {partsSum(d) > num(d.expense) && num(d.expense) > 0
                    ? `По статьям набралось ${formatMoney(partsSum(d))}, эта сумма и будет итогом.`
                    : rest > 0
                      ? `Не разнесено: ${formatMoney(rest)}.`
                      : 'Всё разнесено по статьям.'}
                </p>
              </div>
            )}
          </section>
        )
      })}

      {editable.length > 0 && (
        <div className="save-bar">
          <div className="save-sum">
            <span>Пришло <strong className="money">{formatMoney(totalIn)}</strong></span>
            <span>Ушло <strong className="money">{formatMoney(totalOut)}</strong></span>
          </div>
          <button className="btn" type="submit" disabled={!hadTotals && !totalIn && !totalOut}>
            Сохранить
          </button>
        </div>
      )}
    </form>
  )
}
