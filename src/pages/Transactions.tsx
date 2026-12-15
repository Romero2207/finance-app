import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TxIcon } from '../components/TxIcon'
import { useApp } from '../context/AppContext'
import { formatMoney } from '../lib/money'

export function TransactionsPage() {
  const { data, setCategory, removeTransaction } = useApp()
  const [filter, setFilter] = useState<'all' | 'expense' | 'income' | 'transfer'>('all')
  const [openId, setOpenId] = useState<string | null>(null)

  const list = useMemo(() => {
    return [...data.transactions]
      .filter((t) => (filter === 'all' ? true : t.type === filter))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [data.transactions, filter])

  return (
    <>
      <header className="page-head">
        <h1>История</h1>
        <Link className="icon-btn accent" to="/transactions/new" aria-label="Добавить">
          +
        </Link>
      </header>

      <div className="seg">
        {(
          [
            ['all', 'Все'],
            ['expense', 'Траты'],
            ['income', 'Доходы'],
            ['transfer', 'Переводы'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={filter === id ? 'active' : ''}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="group">
        {list.length === 0 && <div className="empty">Нет операций</div>}
        {list.map((tx) => {
          const cat = data.categories.find((c) => c.id === tx.categoryId)
          const account = data.accounts.find((a) => a.id === tx.accountId)
          const income = tx.type === 'income'
          const transfer = tx.type === 'transfer'
          const open = openId === tx.id
          return (
            <div key={tx.id}>
              <button
                type="button"
                className="row"
                onClick={() => setOpenId(open ? null : tx.id)}
              >
                <TxIcon payee={tx.payee} categoryName={cat?.name} type={tx.type} />
                <div className="row-body">
                  <div className="row-title">{tx.payee || 'Без названия'}</div>
                  <div className="row-sub">
                    {new Date(tx.date).toLocaleDateString('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                    })}
                    {account ? ` · ${account.name}` : ''}
                    {transfer ? ' · перевод' : cat ? ` · ${cat.name}` : ''}
                  </div>
                </div>
                <div className="row-right">
                  <div
                    className={`row-amount money ${transfer ? 'muted-amt' : income ? 'pos' : ''}`}
                  >
                    {transfer
                      ? `${tx.transferKind === 'in' ? '+' : '−'}${formatMoney(tx.amount)}`
                      : `${income ? '+' : '−'}${formatMoney(tx.amount)}`}
                  </div>
                </div>
              </button>
              {open && (
                <div className="expand">
                  {tx.type !== 'transfer' && (
                    <div className="field">
                      <label>Категория</label>
                      <select
                        value={tx.categoryId || ''}
                        onChange={(e) => setCategory(tx.id, e.target.value)}
                      >
                        <option value="">Без категории</option>
                        {data.categories
                          .filter((c) =>
                            c.kind === (tx.type === 'income' ? 'income' : 'expense'),
                          )
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => {
                      if (confirm('Удалить?')) removeTransaction(tx.id)
                    }}
                  >
                    Удалить
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function NewTransactionPage() {
  const { data, addTransaction } = useApp()
  const navigate = useNavigate()
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense')
  const [accountId, setAccountId] = useState(data.accounts[0]?.id || '')
  const [toAccountId, setToAccountId] = useState(data.accounts[1]?.id || '')
  const [amount, setAmount] = useState('')
  const [payee, setPayee] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 16))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const value = Number(amount.replace(',', '.'))
    if (!value || !accountId) return
    addTransaction({
      date: new Date(date).toISOString(),
      amount: value,
      type,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId || undefined,
      payee: payee || (type === 'transfer' ? 'Перевод' : 'Операция'),
      source: 'manual',
    })
    navigate('/transactions')
  }

  return (
    <>
      <header className="page-head">
        <button type="button" className="icon-btn" onClick={() => navigate(-1)} aria-label="Назад">
          ←
        </button>
        <h1>Новая</h1>
        <span style={{ width: 40 }} />
      </header>

      <form onSubmit={onSubmit}>
        <div className="seg orange">
          {(
            [
              ['expense', 'Расход'],
              ['income', 'Доход'],
              ['transfer', 'Перевод'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={type === id ? 'active' : ''}
              onClick={() => setType(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="sheet">
          <div className="field">
            <label>Сумма</label>
            <input
              className="amount-input"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div className="field">
            <label>{type === 'transfer' ? 'Откуда' : 'Счёт'}</label>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {data.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          {type === 'transfer' && (
            <div className="field">
              <label>Куда</label>
              <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                {data.accounts
                  .filter((a) => a.id !== accountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
          {type !== 'transfer' && (
            <>
              <div className="field">
                <label>Куда / откуда</label>
                <input
                  value={payee}
                  onChange={(e) => setPayee(e.target.value)}
                  placeholder="Пятёрочка"
                />
              </div>
              <div className="field">
                <label>Категория</label>
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Позже</option>
                  {data.categories
                    .filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
            </>
          )}
          <div className="field">
            <label>Дата</label>
            <input
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="btn-stack">
          <button className="btn" type="submit">
            Готово
          </button>
        </div>
      </form>
    </>
  )
}
