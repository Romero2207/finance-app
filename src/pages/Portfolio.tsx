import { useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { formatMoney, formatSigned } from '../lib/money'
import type { TradeSide } from '../types'

export function PortfolioPage() {
  const { data, holdings, portfolio, addSecurity, updateSecurity, addTrade, refreshPrices } =
    useApp()
  const broker = data.accounts.find((a) => a.kind === 'broker') || data.accounts[0]
  const brokerCash = broker?.balance || 0
  const accountTotal = portfolio.market + brokerCash
  const [mode, setMode] = useState<'list' | 'paper' | 'trade'>('list')
  const [openId, setOpenId] = useState<string | null>(null)
  const [priceStatus, setPriceStatus] = useState('')
  const [pricesLoading, setPricesLoading] = useState(false)

  async function onRefreshPrices() {
    setPricesLoading(true)
    setPriceStatus('Загружаю цены, это может занять до 30 секунд…')
    try {
      const res = await refreshPrices()
      const stillZero = holdings.filter((h) => !h.lastPrice).length
      setPriceStatus(
        res.updated
          ? `Обновлено: ${res.updated}${stillZero ? ` · без цены: ${stillZero}` : ''}`
          : 'Котировки не пришли. Проверьте сеть и нажмите ещё раз.',
      )
    } catch {
      setPriceStatus('Ошибка загрузки цен (Мосбиржа)')
    } finally {
      setPricesLoading(false)
    }
  }

  const [ticker, setTicker] = useState('')
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')

  const [side, setSide] = useState<TradeSide>('buy')
  const [securityId, setSecurityId] = useState('')
  const [qty, setQty] = useState('')
  const [tradePrice, setTradePrice] = useState('')
  const [fee, setFee] = useState('0')

  function onAddSecurity(e: FormEvent) {
    e.preventDefault()
    if (!ticker.trim()) return
    addSecurity({
      ticker: ticker.trim().toUpperCase(),
      name: name.trim() || ticker.trim().toUpperCase(),
      currency: 'RUB',
      lastPrice: Number(price.replace(',', '.')) || 0,
      priceUpdatedAt: new Date().toISOString(),
    })
    setTicker('')
    setName('')
    setPrice('')
    setMode('list')
  }

  function onAddTrade(e: FormEvent) {
    e.preventDefault()
    if (!broker) return
    const q = Number(qty.replace(',', '.')) || 0
    const p = Number(tradePrice.replace(',', '.')) || 0
    const f = Number(fee.replace(',', '.')) || 0
    if ((side === 'buy' || side === 'sell') && (!securityId || !q || !p)) return
    if ((side === 'deposit' || side === 'withdraw' || side === 'dividend') && !p && !q) return

    addTrade({
      date: new Date().toISOString(),
      securityId: side === 'deposit' || side === 'withdraw' ? undefined : securityId || undefined,
      side,
      quantity: side === 'deposit' || side === 'withdraw' ? 1 : q || 1,
      price: side === 'deposit' || side === 'withdraw' ? p || q : p,
      fee: f,
      accountId: broker.id,
    })
    setQty('')
    setTradePrice('')
    setFee('0')
    setMode('list')
  }

  return (
    <>
      <header className="page-head">
        <h1>Инвестиции</h1>
        {mode === 'list' ? (
          <button type="button" className="icon-btn accent" onClick={() => setMode('trade')} aria-label="Добавить сделку">
            +
          </button>
        ) : (
          <button type="button" className="icon-btn" onClick={() => setMode('list')} aria-label="Назад">
            ←
          </button>
        )}
      </header>

      {mode === 'list' && (
        <>
          <section className="balance-block">
            <div className="balance-label">На брокерском счёте</div>
            <div className="balance-value money">{formatMoney(accountTotal)}</div>
            <div className="balance-meta">
              <div className="balance-meta-item">
                <span>Бумаги</span>
                <strong className="money">{formatMoney(portfolio.market)}</strong>
              </div>
              <div className="balance-meta-item">
                <span>Свободные деньги</span>
                <strong className="money">{formatMoney(brokerCash)}</strong>
              </div>
              <div className="balance-meta-item">
                <span>Прибыль</span>
                <strong className={`money ${portfolio.pnl >= 0 ? 'pos' : 'neg'}`}>
                  {formatSigned(portfolio.pnl)}
                </strong>
              </div>
            </div>
          </section>

          <div className="btn-row three" style={{ marginBottom: 16 }}>
            <button
              type="button"
              className="btn"
              disabled={pricesLoading || !holdings.length}
              onClick={() => void onRefreshPrices()}
            >
              {pricesLoading ? 'Цены…' : 'Обновить цены'}
            </button>
            <button type="button" className="btn secondary" onClick={() => setMode('paper')}>
              Добавить бумагу
            </button>
            <button type="button" className="btn secondary" onClick={() => setMode('trade')}>
              Добавить сделку
            </button>
          </div>
          {priceStatus && <p className="hint">{priceStatus}</p>}

          <div className="group">
            {holdings.length === 0 && <div className="empty">Позиций пока нет</div>}
            {holdings.map((h) => {
              const open = openId === h.securityId
              return (
                <div key={h.securityId}>
                  <button
                    type="button"
                    className="row"
                    onClick={() => setOpenId(open ? null : h.securityId)}
                  >
                    <div className="avatar">{h.ticker.slice(0, 2)}</div>
                    <div className="row-body">
                      <div className="row-title">{h.ticker}</div>
                      <div className="row-sub">
                        {h.quantity} шт · ср. {formatMoney(h.avgPrice, true)}
                      </div>
                    </div>
                    <div className="row-right">
                      <div className="row-amount money">{formatMoney(h.marketValue)}</div>
                      <div
                        className={`row-sub money ${h.pnl >= 0 ? 'pos' : 'neg'}`}
                        style={{ marginTop: 2 }}
                      >
                        {formatSigned(h.pnl)}
                      </div>
                    </div>
                  </button>
                  {open && (
                    <div className="expand">
                      <div className="field">
                        <label>Цена сейчас</label>
                        <input
                          inputMode="decimal"
                          defaultValue={String(h.lastPrice)}
                          onBlur={(e) => {
                            const v = Number(e.target.value.replace(',', '.'))
                            if (Number.isFinite(v)) updateSecurity(h.securityId, { lastPrice: v })
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      {mode === 'paper' && (
        <form onSubmit={onAddSecurity}>
          <div className="sheet">
            <div className="grid-2">
              <div className="field">
                <label>Тикер</label>
                <input value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="SBER" required />
              </div>
              <div className="field">
                <label>Цена</label>
                <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="280" />
              </div>
            </div>
            <div className="field">
              <label>Название</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Сбербанк" />
            </div>
          </div>
          <div className="btn-stack">
            <button className="btn" type="submit">
              Добавить
            </button>
          </div>
        </form>
      )}

      {mode === 'trade' && (
        <form onSubmit={onAddTrade}>
          <div className="seg">
            {(
              [
                ['buy', 'Купить'],
                ['sell', 'Продать'],
                ['deposit', 'Ввод'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={side === id ? 'active' : ''}
                onClick={() => setSide(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="sheet">
            {(side === 'buy' || side === 'sell') && (
              <div className="field">
                <label>Бумага</label>
                <select value={securityId} onChange={(e) => setSecurityId(e.target.value)} required>
                  <option value="">Выберите</option>
                  {data.securities.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.ticker}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid-2">
              {(side === 'buy' || side === 'sell') && (
                <div className="field">
                  <label>Кол-во</label>
                  <input value={qty} onChange={(e) => setQty(e.target.value)} required />
                </div>
              )}
              <div className="field">
                <label>{side === 'deposit' ? 'Сумма' : 'Цена'}</label>
                <input value={tradePrice} onChange={(e) => setTradePrice(e.target.value)} required />
              </div>
            </div>
            {(side === 'buy' || side === 'sell') && (
              <div className="field">
                <label>Комиссия</label>
                <input value={fee} onChange={(e) => setFee(e.target.value)} />
              </div>
            )}
          </div>
          <div className="btn-stack">
            <button className="btn" type="submit">
              Записать
            </button>
          </div>
        </form>
      )}
    </>
  )
}
