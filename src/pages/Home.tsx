import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MonthSwitcher } from '../components/MonthSwitcher'
import { TxIcon } from '../components/TxIcon'
import { UploadButton } from '../components/UploadButton'
import { useApp } from '../context/AppContext'
import { buildInsights, monthLabel, monthShort, monthTotals, shiftMonth, summarize } from '../lib/analysis'
import { formatMoney, formatSigned } from '../lib/money'
import { maybeNotifyImportDue } from '../lib/notify'

export function HomePage() {
  const { data, month, setMonth, portfolio, importDue, startDemo, demo } = useApp()
  const [showAll, setShowAll] = useState(false)
  const [showAllInsights, setShowAllInsights] = useState(false)

  useEffect(() => {
    if (!demo) maybeNotifyImportDue(importDue.map((a) => a.name))
  }, [importDue, demo])

  const s = useMemo(() => summarize(data, month), [data, month])
  const insights = useMemo(() => buildInsights(data, s), [data, s])
  const history = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const m = shiftMonth(month, i - 5)
        return { m, ...monthTotals(data.transactions, m) }
      }),
    [data, month],
  )

  const brokerCash = data.accounts.filter((a) => a.kind === 'broker').reduce((sum, a) => sum + a.balance, 0)
  const investTotal = portfolio.market + brokerCash

  if (!data.transactions.length) {
    return (
      <div className="welcome">
        <div>
          <h1>Разберёмся, куда уходят деньги</h1>
          <p>
            Загрузите выписки из банков. «Сводка» сама разложит траты по статьям и покажет, сколько
            пришло, ушло и осталось за месяц.
          </p>
          <div className="btn-stack">
            <UploadButton />
            <Link className="btn secondary" to="/totals">
              Ввести итоги за месяц вручную
            </Link>
            <button type="button" className="btn ghost" onClick={startDemo}>
              Посмотреть на примере
            </button>
          </div>
          <p className="hint">
            Можно выбрать сразу несколько файлов. Если банка ещё нет, он появится после сохранения.
            Всё остаётся на этом устройстве.
          </p>
          {investTotal > 0 && (
            <Link className="link-quiet" to="/portfolio">
              Инвестиции: {formatMoney(investTotal)}
            </Link>
          )}
        </div>
        <aside className="card welcome-side">
          <h2>Что произойдёт после загрузки</h2>
          <ol>
            <li>Операции разложатся по статьям: еда, жильё, транспорт и другие.</li>
            <li>Переводы между своими счетами не попадут в траты.</li>
            <li>Новый банк добавится сам, если его ещё нет в списке.</li>
          </ol>
        </aside>
      </div>
    )
  }

  const empty = !s.txs.length
  const cats = showAll ? s.categories : s.categories.slice(0, 7)
  const maxCat = Math.max(1, ...s.categories.map((c) => c.value))
  const maxHist = Math.max(1, ...history.map((h) => Math.max(h.income, h.expense)))
  const hasHistory = history.filter((h) => h.income || h.expense).length > 1
  const spentShare = s.income > 0 ? Math.min(100, (s.expense / s.income) * 100) : 100

  return (
    <>
      <header className="page-head home-head">
        <MonthSwitcher />
        <div className="head-actions">
          <Link className="btn secondary" to="/totals">
            Ввести суммы
          </Link>
          <UploadButton />
        </div>
      </header>

      {empty ? (
        <div className="card empty-month">
          <h2>За этот месяц данных нет</h2>
          <p className="hint">Загрузите выписку или впишите итоги по банкам кнопками выше.</p>
        </div>
      ) : (
        <div className="dash">
          <section className="card summary" aria-label="Итог месяца">
            <div className="sum-cell">
              <span>Пришло</span>
              <strong className="money pos">{formatMoney(s.income)}</strong>
            </div>
            <div className="sum-cell">
              <span>Ушло</span>
              <strong className="money">{formatMoney(s.expense)}</strong>
            </div>
            <div className="sum-cell main">
              <span>{s.left < 0 ? 'Перерасход' : 'Осталось'}</span>
              <strong className={`money${s.left < 0 ? ' neg' : ''}`}>{formatMoney(Math.abs(s.left))}</strong>
            </div>
            {s.income > 0 && (
              <div className="sum-bar">
                <div className="track">
                  <div className={`fill${s.left < 0 ? ' over' : ''}`} style={{ width: `${spentShare}%` }} />
                </div>
                <span>Потрачено {Math.round((s.expense / s.income) * 100)}% дохода</span>
              </div>
            )}
          </section>

          <div className="dash-col">
            <section className="card">
              <h2>По банкам</h2>
              <table className="banks">
                <thead>
                  <tr>
                    <th>Банк</th>
                    <th>Пришло</th>
                    <th>Ушло</th>
                  </tr>
                </thead>
                <tbody>
                  {s.accounts.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Link to={a.count ? `/transactions?acc=${a.id}` : '/totals'}>{a.name}</Link>
                      </td>
                      {a.count ? (
                        <>
                          <td className="money">{a.income ? formatMoney(a.income) : '—'}</td>
                          <td className="money">{a.expense ? formatMoney(a.expense) : '—'}</td>
                        </>
                      ) : (
                        <td colSpan={2}>
                          <Link className="link-quiet" to="/totals">
                            Добавить
                          </Link>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Итого</td>
                    <td className="money">{formatMoney(s.income)}</td>
                    <td className="money">{formatMoney(s.expense)}</td>
                  </tr>
                </tfoot>
              </table>
              {(s.ownTransfers > 0 || s.invested !== 0) && (
                <p className="hint">
                  Не считаются тратами:{' '}
                  {[
                    s.ownTransfers > 0 && `переводы между своими счетами ${formatMoney(s.ownTransfers)}`,
                    s.invested > 0 && `в инвестиции ${formatMoney(s.invested)}`,
                    s.invested < 0 && `вывод из инвестиций ${formatMoney(-s.invested)}`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  .
                </p>
              )}
            </section>

            <section className="card">
              <h2>Куда ушли деньги</h2>
              {!cats.length && <p className="hint">Расходов за этот месяц нет.</p>}
              <div className="cats">
                {cats.map((c) => (
                  <Link key={c.id} className="cat" to={`/transactions?cat=${c.id}`}>
                    <TxIcon name={c.name} color={c.id === 'none' ? undefined : c.color} />
                    <div className="cat-body">
                      <div className="cat-top">
                        <span className="cat-name">{c.name}</span>
                        <span className="cat-share">{Math.round((c.value / s.expense) * 100)}%</span>
                        <strong className="money">{formatMoney(c.value)}</strong>
                      </div>
                      <div className="track">
                        <div className="fill" style={{ width: `${Math.max(2, (c.value / maxCat) * 100)}%`, background: c.color }} />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
              {s.categories.length > 7 && (
                <button type="button" className="link-quiet more" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Свернуть' : `Показать все (${s.categories.length})`}
                </button>
              )}
            </section>
          </div>

          <div className="dash-col">
            {insights.length > 0 && (
              <section className="card">
                <h2>Что видно по месяцу</h2>
                <ul className="insights">
                  {(showAllInsights ? insights : insights.slice(0, 6)).map((i) => {
                    const body = (
                      <>
                        <span>{i.text}</span>
                        {i.detail && <small>{i.detail}</small>}
                      </>
                    )
                    return (
                      <li key={i.text} className={i.tone}>
                        {i.to ? <Link to={i.to}>{body}</Link> : <div>{body}</div>}
                      </li>
                    )
                  })}
                </ul>
                {insights.length > 6 && (
                  <button type="button" className="link-quiet more" onClick={() => setShowAllInsights((v) => !v)}>
                    {showAllInsights ? 'Свернуть' : 'Показать ещё'}
                  </button>
                )}
              </section>
            )}

            {hasHistory && (
              <section className="card">
                <div className="card-head">
                  <h2>По месяцам</h2>
                  <div className="legend">
                    <span><i className="in" />Пришло</span>
                    <span><i className="out" />Ушло</span>
                  </div>
                </div>
                <div className="hist">
                  {history.map((h) => (
                    <button
                      key={h.m}
                      type="button"
                      className={h.m === month ? 'active' : ''}
                      onClick={() => setMonth(h.m)}
                      title={`${monthLabel(h.m)}: пришло ${formatMoney(h.income)}, ушло ${formatMoney(h.expense)}`}
                      aria-label={`${monthLabel(h.m)}: пришло ${formatMoney(h.income)}, ушло ${formatMoney(h.expense)}`}
                    >
                      <span className="bars">
                        <i className="in" style={{ height: `${(h.income / maxHist) * 100}%` }} />
                        <i className="out" style={{ height: `${(h.expense / maxHist) * 100}%` }} />
                      </span>
                      {monthShort(h.m)}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {investTotal > 0 && (
              <Link className="card invest-link" to="/portfolio">
                <div>
                  <span className="muted">Инвестиции</span>
                  <strong className="money">{formatMoney(investTotal)}</strong>
                </div>
                {portfolio.market > 0 && (
                  <span className={`money ${portfolio.pnl >= 0 ? 'pos' : 'neg'}`}>{formatSigned(portfolio.pnl)}</span>
                )}
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  )
}
