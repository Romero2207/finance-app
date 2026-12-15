import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { accountKindLabel, initials } from '../lib/labels'
import { formatMoney, formatSigned } from '../lib/money'

export function HomePage() {
  const { data, netWorth, monthExpense, monthIncome, portfolio, importDue } = useApp()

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
        <Link className="icon-btn accent" to="/transactions/new" aria-label="Добавить">
          +
        </Link>
      </header>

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
            <span>Расходы</span>
            <strong className="money">{formatMoney(monthExpense)}</strong>
          </div>
          <div className="balance-meta-item">
            <span>Доходы</span>
            <strong className="money pos">{formatMoney(monthIncome)}</strong>
          </div>
          <div className="balance-meta-item">
            <span>Портфель</span>
            <strong className="money">{formatMoney(portfolio.market)}</strong>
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
            <h2>Расходы</h2>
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
            const account = data.accounts.find((a) => a.id === tx.accountId)
            const income = tx.type === 'income'
            return (
              <div className="row" key={tx.id}>
                <div className={`avatar${income ? ' green' : ''}`}>
                  {initials(tx.payee || cat?.name || accountKindLabel(account?.kind || 'card'))}
                </div>
                <div className="row-body">
                  <div className="row-title">{tx.payee || cat?.name || 'Операция'}</div>
                  <div className="row-sub">
                    {new Date(tx.date).toLocaleDateString('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                    })}
                    {cat ? ` · ${cat.name}` : ''}
                  </div>
                </div>
                <div className="row-right">
                  <div className={`row-amount money ${income ? 'pos' : ''}`}>
                    {income ? '+' : '−'}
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
