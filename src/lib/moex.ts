/** Котировки Мосбиржи через JSONP (в браузере нет CORS у iss.moex.com) */

export type PriceQuery = {
  ticker: string
  isin?: string
  moexSecid?: string
}

type Board = { market: 'shares' | 'bonds'; board: string; percent: boolean }

const BOARDS: Board[] = [
  { market: 'shares', board: 'TQBR', percent: false },
  { market: 'shares', board: 'TQTF', percent: false },
  { market: 'bonds', board: 'TQOB', percent: true },
  { market: 'bonds', board: 'TQCB', percent: true },
  { market: 'bonds', board: 'TQIR', percent: true },
]

type IssTable = { columns?: string[]; data?: unknown[][] }
type IssPayload = {
  securities?: IssTable
  marketdata?: IssTable
}

function colIndex(columns: string[] | undefined, name: string): number {
  return columns?.indexOf(name) ?? -1
}

function toNum(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function asRub(raw: number, percent: boolean): number {
  if (!raw) return 0
  // Облигации: цена в % от номинала 1000 → рубли
  const px = percent && raw > 0 && raw < 500 ? raw * 10 : raw
  return Math.round(px * 100) / 100
}

function loadJsonp(url: string, timeoutMs = 25000): Promise<IssPayload> {
  // Node / тесты — обычный fetch .json
  if (typeof document === 'undefined') {
    const jsonUrl = url.replace(/\.jsonp\b/i, '.json').replace(/([?&])callback=[^&]*/g, '')
    return fetch(jsonUrl).then((r) => {
      if (!r.ok) throw new Error(`MOEX ${r.status}`)
      return r.json() as Promise<IssPayload>
    })
  }

  return new Promise((resolve, reject) => {
    const cb = `__moex_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
    const script = document.createElement('script')
    let done = false
    const timer = window.setTimeout(() => finish(() => reject(new Error('MOEX timeout'))), timeoutMs)

    function finish(fn: () => void) {
      if (done) return
      done = true
      window.clearTimeout(timer)
      try {
        delete (window as unknown as Record<string, unknown>)[cb]
      } catch {
        /* ignore */
      }
      script.remove()
      fn()
    }

    ;(window as unknown as Record<string, unknown>)[cb] = (data: IssPayload) => {
      finish(() => resolve(data || {}))
    }
    script.onerror = () => finish(() => reject(new Error('MOEX jsonp error')))
    const sep = url.includes('?') ? '&' : '?'
    script.src = `${url}${sep}callback=${cb}`
    document.head.appendChild(script)
  })
}

function boardUrl(b: Board): string {
  return (
    `https://iss.moex.com/iss/engines/stock/markets/${b.market}/boards/${b.board}/securities.jsonp` +
    `?iss.meta=off&iss.only=securities,marketdata` +
    `&securities.columns=SECID,ISIN,PREVPRICE,SHORTNAME` +
    `&marketdata.columns=SECID,LAST,MARKETPRICE,LCURRENTPRICE`
  )
}

/** Индекс цен одной доски: SECID / ISIN → рубли */
async function loadBoardIndex(b: Board): Promise<Map<string, number>> {
  const map = new Map<string, number>()
  try {
    const payload = await loadJsonp(boardUrl(b))
    const sCols = payload.securities?.columns || []
    const mCols = payload.marketdata?.columns || []
    const iSec = colIndex(sCols, 'SECID')
    const iIsin = colIndex(sCols, 'ISIN')
    const iPrev = colIndex(sCols, 'PREVPRICE')
    const iMdSec = colIndex(mCols, 'SECID')
    const iLast = colIndex(mCols, 'LAST')
    const iMkt = colIndex(mCols, 'MARKETPRICE')
    const iCur = colIndex(mCols, 'LCURRENTPRICE')

    const live = new Map<string, number>()
    for (const row of payload.marketdata?.data || []) {
      const secid = String(row[iMdSec] || '').toUpperCase()
      if (!secid) continue
      const px = toNum(row[iCur]) || toNum(row[iLast]) || toNum(row[iMkt])
      if (px > 0) live.set(secid, px)
    }

    for (const row of payload.securities?.data || []) {
      const secid = String(row[iSec] || '').toUpperCase()
      if (!secid) continue
      const isin = String(row[iIsin] || '').toUpperCase()
      const raw = live.get(secid) || toNum(row[iPrev])
      const px = asRub(raw, b.percent)
      if (!px) continue
      map.set(secid, px)
      if (isin) map.set(isin, px)
    }
  } catch {
    /* доска недоступна */
  }
  return map
}

function lookup(index: Map<string, number>, q: PriceQuery): number {
  const keys = [q.moexSecid, q.isin, q.ticker]
    .filter(Boolean)
    .map((k) => String(k).toUpperCase())

  for (const k of keys) {
    const hit = index.get(k)
    if (hit) return hit
  }

  // ОФЗ: SU26252 → SU26252RMFS5
  for (const k of keys) {
    if (!/^SU\d{5}$/i.test(k)) continue
    for (const [secid, px] of index) {
      if (secid.startsWith(k) && px > 0) return px
    }
  }

  return 0
}

/** Тянет цены по всем доскам одним проходом (JSONP, без CORS) */
export async function fetchMoexPrices(items: PriceQuery[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  if (!items.length) return out

  const indexes = await Promise.all(BOARDS.map((b) => loadBoardIndex(b)))
  const merged = new Map<string, number>()
  for (const idx of indexes) {
    for (const [k, v] of idx) {
      if (!merged.has(k)) merged.set(k, v)
    }
  }

  for (const it of items) {
    const px = lookup(merged, it)
    if (!px) continue
    out.set(it.ticker.toUpperCase(), px)
    if (it.isin) out.set(it.isin.toUpperCase(), px)
    if (it.moexSecid) out.set(it.moexSecid.toUpperCase(), px)
  }

  return out
}
