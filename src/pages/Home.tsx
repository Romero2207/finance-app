import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { TxIcon } from '../components/TxIcon'
import { useApp } from '../context/AppContext'
import { maybeNotifyImportDue } from '../lib/notify'
import { formatMoney, formatSigned } from '../lib/money'
import { APP_VERSION, WHATS_NEW } from '../lib/version'

export function HomePage() {
  const { data, netWorth, monthExpense, monthIncome, portfolio, importDue } = useApp()
  const [showWhatsNew, setShowWhatsNew] = useState(() => {
    return localStorage.getItem('svodka-seen-version') !== APP_VERSION
  })

  useEffect(() => {
    maybeNotifyImportDue(importDue.map((a) => a.name))
  }, [importDue])

  const cash = data.accounts
    .filter((a) => a.includeInNetWorth && a.kind !== 'broker')
    .reduce((s, a) => s + a.balance, 0)
  const brokerCash = data.accounts
    .filter((a) => a.includeInNetWorth && a.kind === 'broker')
    .reduce((s, a) => s + a.balance, 0)
  const investTotal = portfolio.market + brokerCash
  const monthDelta = monthIncome - monthExpense

  const byCat = new Map<string, { value: number; color: string }>()
  const ym = new Date().toISOString().slice(0, 7)
  for (const tx of data.transactions) {
    if (tx.type !== 'expense' || !tx.date.startsWith(ym)) continue
    const cat = data.categories.find((c) => c.id === tx.categoryId)
    const key = cat?.name || 'Прочее'
    const prev = byCat.get(key)
    byCat.set(key, {
      value: (prev?.value || 0) + tx.amount,
      color: cat?.color || '#ffb400',
    })
  }
  const chartData = [...byCat.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5)
  const maxCat = chartData[0]?.value || 1

  const recent = [...data.transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8)

  return (
    <>
      <header className="page-head">
        <h1>Сводка</h1>
      </header>

      {showWhatsNew && (
        <div className="banner">
          <span>
            v{APP_VERSION}: {WHATS_NEW}
          </span>
          <button
            type="button"
            className="link-quiet"
            onClick={() => {
              localStorage.setItem('svodka-seen-version', APP_VERSION)
              setShowWhatsNew(false)
            }}
          >
            Ок
          </button>
        </div>
      )}

      {importDue.length > 0 && (
        <div className="banner">
          <span>Обновить {importDue.map((a) => a.name).join(', ')}</span>
          <Link to="/import">Импорт</Link>
        </div>
      )}

      <section className="balance-block">
        <div className="balance-label">Всего средств</div>
        <div className="balance-value money">{formatMoney(netWorth)}</div>
        <div className="balance-meta">
          <div className="balance-meta-item">
            <span>Карты / нал</span>
            <strong className="money">{formatMoney(cash)}</strong>
          </div>
          <div className="balance-meta-item">
            <span>Инвест</span>
            <strong className="money">{formatMoney(investTotal)}</strong>
          </div>
          <div className="balance-meta-item">
            <span>Расходы мес.</span>
            <strong className="money">{formatMoney(monthExpense)}</strong>
          </div>
          <div className="balance-meta-item">
            <span>Доходы мес.</span>
            <strong className="money pos">{formatMoney(monthIncome)}</strong>
          </div>
          <div className="balance-meta-item">
            <span>Итог мес.</span>
            <strong className={`money ${monthDelta >= 0 ? 'pos' : 'neg'}`}>
              {formatSigned(monthDelta)}
            </strong>
          </div>
          <div className="balance-meta-item">
            <span>PnL</span>
            <strong className={`money ${portfolio.pnl >= 0 ? 'pos' : 'neg'}`}>
              {formatSigned(portfolio.pnl)}
            </strong>
          </div>
        </div>
      </section>

      <div className="accounts-scroll">
        {data.accounts.map((a, i) => (
          <div className={`account-chip${i === 0 ? ' accent' : ''}`} key={a.id}>
            <div className="name">{a.name}</div>
            <div className="sum money">{formatMoney(a.balance)}</div>
          </div>
        ))}
      </div>

      {chartData.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>Куда ушли деньги</h2>
          </div>
          <div className="group" style={{ padding: 16 }}>
            <div className="bar-list">
              {chartData.map((d) => (
                <div className="bar-row" key={d.name}>
                  <div className="label">{d.name}</div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.max(8, (d.value / maxCat) * 100)}%`,
                        background: d.color,
                      }}
                    />
                  </div>
                  <div className="val money">{formatMoney(d.value)}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Операции</h2>
          <Link className="link-quiet" to="/transactions">
            Все
          </Link>
        </div>
        <div className="group">
          {recent.length === 0 && <div className="empty">Пока нет операций</div>}
          {recent.map((tx) => {
            const cat = data.categories.find((c) => c.id === tx.categoryId)
            const income = tx.type === 'income' || (tx.type === 'transfer' && tx.transferKind === 'in')
            const transfer = tx.type === 'transfer'
            return (
              <div className="row" key={tx.id}>
                <TxIcon payee={tx.payee} categoryName={cat?.name} type={tx.type} />
                <div className="row-body">
                  <div className="row-title">{tx.payee || cat?.name || 'Операция'}</div>
                  <div className="row-sub">
                    {new Date(tx.date).toLocaleDateString('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                    })}
                    {transfer ? ' · перевод' : cat ? ` · ${cat.name}` : ''}
                  </div>
                </div>
                <div className="row-right">
                  <div className={`row-amount money ${transfer ? 'muted-amt' : income ? 'pos' : ''}`}>
                    {transfer ? (tx.transferKind === 'in' ? '+' : '−') : income ? '+' : '−'}
                    {formatMoney(tx.amount)}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}
