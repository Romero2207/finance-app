/** Котировки Мосбиржи через JSONP (iss.moex.com без CORS в браузере) */

export type PriceQuery = {
  ticker: string
  isin?: string
  moexSecid?: string
}

type Board = { market: 'shares' | 'bonds'; board: string; percent: boolean }

/** Сначала лёгкие доски целиком; тяжёлый TQCB — только точечно по бумагам */
const SNAPSHOT_BOARDS: Board[] = [
  { market: 'shares', board: 'TQBR', percent: false },
  { market: 'shares', board: 'TQTF', percent: false },
  { market: 'bonds', board: 'TQOB', percent: true },
]

const POINT_BOARDS: Board[] = [
  { market: 'bonds', board: 'TQCB', percent: true },
  { market: 'bonds', board: 'TQIR', percent: true },
  { market: 'bonds', board: 'TQOB', percent: true },
  { market: 'shares', board: 'TQBR', percent: false },
  { market: 'shares', board: 'TQTF', percent: false },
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

/** % от номинала 1000 → рубли; + НКД (уже в рублях) */
function dirtyRub(cleanRaw: number, accrued: number, percent: boolean): number {
  if (!cleanRaw && !accrued) return 0
  const clean = percent && cleanRaw > 0 && cleanRaw < 500 ? cleanRaw * 10 : cleanRaw
  const px = clean + (accrued > 0 ? accrued : 0)
  return Math.round(px * 100) / 100
}

function loadJsonp(url: string, timeoutMs = 20000): Promise<IssPayload> {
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

function snapshotUrl(b: Board): string {
  return (
    `https://iss.moex.com/iss/engines/stock/markets/${b.market}/boards/${b.board}/securities.jsonp` +
    `?iss.meta=off&iss.only=securities,marketdata` +
    `&securities.columns=SECID,ISIN,PREVPRICE,ACCRUEDINT` +
    `&marketdata.columns=SECID,LAST,MARKETPRICE,LCURRENTPRICE,ACCRUEDINT`
  )
}

function pointUrl(b: Board, secid: string): string {
  return (
    `https://iss.moex.com/iss/engines/stock/markets/${b.market}/boards/${b.board}` +
    `/securities/${encodeURIComponent(secid)}.jsonp` +
    `?iss.meta=off&iss.only=securities,marketdata` +
    `&securities.columns=SECID,ISIN,PREVPRICE,ACCRUEDINT` +
    `&marketdata.columns=SECID,LAST,MARKETPRICE,LCURRENTPRICE,ACCRUEDINT`
  )
}

function priceFromPayload(payload: IssPayload, percent: boolean): number {
  const sCols = payload.securities?.columns || []
  const mCols = payload.marketdata?.columns || []
  const sRow = payload.securities?.data?.[0]
  const mRow = payload.marketdata?.data?.[0]
  if (!sRow && !mRow) return 0

  const iPrev = colIndex(sCols, 'PREVPRICE')
  const iAccS = colIndex(sCols, 'ACCRUEDINT')
  const iLast = colIndex(mCols, 'LAST')
  const iMkt = colIndex(mCols, 'MARKETPRICE')
  const iCur = colIndex(mCols, 'LCURRENTPRICE')
  const iAccM = colIndex(mCols, 'ACCRUEDINT')

  const clean =
    (mRow ? toNum(mRow[iCur]) || toNum(mRow[iLast]) || toNum(mRow[iMkt]) : 0) ||
    (sRow ? toNum(sRow[iPrev]) : 0)
  const accrued =
    (mRow && iAccM >= 0 ? toNum(mRow[iAccM]) : 0) || (sRow && iAccS >= 0 ? toNum(sRow[iAccS]) : 0)
  return dirtyRub(clean, accrued, percent)
}

async function loadBoardIndex(b: Board): Promise<Map<string, number>> {
  const map = new Map<string, number>()
  try {
    const payload = await loadJsonp(snapshotUrl(b), 25000)
    const sCols = payload.securities?.columns || []
    const mCols = payload.marketdata?.columns || []
    const iSec = colIndex(sCols, 'SECID')
    const iIsin = colIndex(sCols, 'ISIN')
    const iPrev = colIndex(sCols, 'PREVPRICE')
    const iAccS = colIndex(sCols, 'ACCRUEDINT')
    const iMdSec = colIndex(mCols, 'SECID')
    const iLast = colIndex(mCols, 'LAST')
    const iMkt = colIndex(mCols, 'MARKETPRICE')
    const iCur = colIndex(mCols, 'LCURRENTPRICE')
    const iAccM = colIndex(mCols, 'ACCRUEDINT')

    const live = new Map<string, { clean: number; accrued: number }>()
    for (const row of payload.marketdata?.data || []) {
      const secid = String(row[iMdSec] || '').toUpperCase()
      if (!secid) continue
      const clean = toNum(row[iCur]) || toNum(row[iLast]) || toNum(row[iMkt])
      const accrued = iAccM >= 0 ? toNum(row[iAccM]) : 0
      if (clean > 0 || accrued > 0) live.set(secid, { clean, accrued })
    }

    for (const row of payload.securities?.data || []) {
      const secid = String(row[iSec] || '').toUpperCase()
      if (!secid) continue
      const isin = String(row[iIsin] || '').toUpperCase()
      const liveRow = live.get(secid)
      const clean = liveRow?.clean || toNum(row[iPrev])
      const accrued = liveRow?.accrued || (iAccS >= 0 ? toNum(row[iAccS]) : 0)
      const px = dirtyRub(clean, accrued, b.percent)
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

  for (const k of keys) {
    if (!/^SU\d{5}$/i.test(k)) continue
    for (const [secid, px] of index) {
      if (secid.startsWith(k) && px > 0) return px
    }
  }
  return 0
}

async function fetchPointPrice(q: PriceQuery): Promise<number> {
  const candidates = [q.moexSecid, q.isin, q.ticker].filter(Boolean) as string[]
  // ОФЗ коротко → попробуем типичные суффиксы
  const expanded = [...candidates]
  for (const c of candidates) {
    if (/^SU\d{5}$/i.test(c)) {
      for (const suf of ['RMFS0', 'RMFS1', 'RMFS2', 'RMFS3', 'RMFS4', 'RMFS5', 'RMFS6', 'RMFS7', 'RMFS8', 'RMFS9']) {
        expanded.push(c + suf)
      }
    }
  }

  for (const secid of expanded) {
    for (const b of POINT_BOARDS) {
      try {
        const payload = await loadJsonp(pointUrl(b, secid), 12000)
        const px = priceFromPayload(payload, b.percent)
        if (px > 0) return px
      } catch {
        /* next */
      }
    }
  }
  return 0
}

async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let i = 0
  async function worker() {
    while (i < items.length) {
      const idx = i++
      out[idx] = await fn(items[idx])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()))
  return out
}

/** Цены портфеля: снимки акций/ОФЗ + точечные запросы по остальным (корп. облигации) */
export async function fetchMoexPrices(items: PriceQuery[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  if (!items.length) return out

  const indexes = await Promise.all(SNAPSHOT_BOARDS.map((b) => loadBoardIndex(b)))
  const merged = new Map<string, number>()
  for (const idx of indexes) {
    for (const [k, v] of idx) {
      if (!merged.has(k)) merged.set(k, v)
    }
  }

  const missing: PriceQuery[] = []
  for (const it of items) {
    const px = lookup(merged, it)
    if (px > 0) {
      out.set(it.ticker.toUpperCase(), px)
      if (it.isin) out.set(it.isin.toUpperCase(), px)
      if (it.moexSecid) out.set(it.moexSecid.toUpperCase(), px)
    } else {
      missing.push(it)
    }
  }

  if (missing.length) {
    await mapPool(missing, 4, async (it) => {
      const px = await fetchPointPrice(it)
      if (px <= 0) return
      out.set(it.ticker.toUpperCase(), px)
      if (it.isin) out.set(it.isin.toUpperCase(), px)
      if (it.moexSecid) out.set(it.moexSecid.toUpperCase(), px)
    })
  }

  return out
}
