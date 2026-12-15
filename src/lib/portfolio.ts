import type { Security, Trade } from '../types'

export interface Holding {
  securityId: string
  ticker: string
  name: string
  quantity: number
  avgPrice: number
  lastPrice: number
  marketValue: number
  costBasis: number
  pnl: number
  pnlPct: number
}

export function computeHoldings(securities: Security[], trades: Trade[]): Holding[] {
  const map = new Map<
    string,
    { qty: number; cost: number }
  >()

  for (const t of trades) {
    if (!t.securityId) continue
    if (t.side !== 'buy' && t.side !== 'sell') continue
    const cur = map.get(t.securityId) || { qty: 0, cost: 0 }
    if (t.side === 'buy') {
      cur.cost += t.quantity * t.price + t.fee
      cur.qty += t.quantity
    } else {
      const avg = cur.qty > 0 ? cur.cost / cur.qty : t.price
      cur.qty -= t.quantity
      cur.cost -= avg * t.quantity
      if (cur.qty <= 1e-8) {
        cur.qty = 0
        cur.cost = 0
      }
    }
    map.set(t.securityId, cur)
  }

  const holdings: Holding[] = []
  for (const s of securities) {
    const pos = map.get(s.id)
    if (!pos || pos.qty <= 0) continue
    const avgPrice = pos.cost / pos.qty
    const marketValue = pos.qty * s.lastPrice
    const pnl = marketValue - pos.cost
    holdings.push({
      securityId: s.id,
      ticker: s.ticker,
      name: s.name,
      quantity: pos.qty,
      avgPrice,
      lastPrice: s.lastPrice,
      marketValue,
      costBasis: pos.cost,
      pnl,
      pnlPct: pos.cost ? (pnl / pos.cost) * 100 : 0,
    })
  }

  return holdings.sort((a, b) => b.marketValue - a.marketValue)
}

export function portfolioTotals(holdings: Holding[]) {
  const market = holdings.reduce((s, h) => s + h.marketValue, 0)
  const cost = holdings.reduce((s, h) => s + h.costBasis, 0)
  return { market, cost, pnl: market - cost }
}
