/** Котировки Мосбиржи (ISS API) для оценки портфеля */

type Board = { market: 'shares' | 'bonds'; board: string; percent?: boolean }

const BOARDS: Board[] = [
  { market: 'shares', board: 'TQBR' },
  { market: 'shares', board: 'TQTF' },
  { market: 'bonds', board: 'TQOB', percent: true },
  { market: 'bonds', board: 'TQCB', percent: true },
  { market: 'bonds', board: 'TQIR', percent: true },
]

function pickPrice(row: unknown[], percent: boolean): number {
  // SECID, LAST, MARKETPRICE, LCURRENTPRICE
  const last = Number(row[1]) || 0
  const market = Number(row[2]) || 0
  const cur = Number(row[3]) || 0
  let px = cur || last || market
  if (!px) return 0
  if (percent && px > 0 && px < 500) px = px * 10 // 85.12% → 851.2 ₽ при номинале 1000
  return Math.round(px * 100) / 100
}

async function fetchBoardPrice(secid: string, b: Board): Promise<number> {
  const url =
    `https://iss.moex.com/iss/engines/stock/markets/${b.market}/boards/${b.board}` +
    `/securities/${encodeURIComponent(secid)}.json` +
    `?iss.meta=off&iss.only=marketdata` +
    `&marketdata.columns=SECID,LAST,MARKETPRICE,LCURRENTPRICE`
  const res = await fetch(url)
  if (!res.ok) return 0
  const json = (await res.json()) as { marketdata?: { data?: unknown[][] } }
  const row = json.marketdata?.data?.[0]
  if (!row) return 0
  return pickPrice(row, !!b.percent)
}

/** Резолв тикера/ISIN в secid через поиск ISS */
async function resolveSecid(query: string): Promise<string | null> {
  const url =
    `https://iss.moex.com/iss/securities.json?iss.meta=off&iss.only=securities` +
    `&securities.columns=secid,isin,name,group` +
    `&q=${encodeURIComponent(query)}`
  const res = await fetch(url)
  if (!res.ok) return null
  const json = (await res.json()) as { securities?: { data?: unknown[][] } }
  const rows = json.securities?.data || []
  const q = query.toUpperCase()
  const exact = rows.find((r) => String(r[0]).toUpperCase() === q || String(r[1]).toUpperCase() === q)
  if (exact) return String(exact[0])
  // ОФЗ: SU26252 → SU26252RMFS…
  const ofz = rows.find((r) => String(r[0]).toUpperCase().startsWith(q) && /^SU\d{5}/i.test(q))
  if (ofz) return String(ofz[0])
  return rows[0] ? String(rows[0][0]) : null
}

export type PriceQuery = {
  ticker: string
  isin?: string
  moexSecid?: string
}

export async function fetchMoexPrices(
  items: PriceQuery[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const unique = new Map<string, PriceQuery>()
  for (const it of items) {
    const key = (it.moexSecid || it.isin || it.ticker).toUpperCase()
    if (!unique.has(key)) unique.set(key, it)
  }

  await Promise.all(
    [...unique.values()].map(async (it) => {
      const candidates = [
        it.moexSecid,
        it.ticker,
        it.isin,
      ].filter(Boolean) as string[]

      let price = 0
      for (const secid of candidates) {
        for (const board of BOARDS) {
          try {
            price = await fetchBoardPrice(secid, board)
          } catch {
            price = 0
          }
          if (price > 0) break
        }
        if (price > 0) break
      }

      if (!price) {
        const q = it.isin || it.moexSecid || it.ticker
        try {
          const resolved = await resolveSecid(q)
          if (resolved) {
            for (const board of BOARDS) {
              price = await fetchBoardPrice(resolved, board)
              if (price > 0) break
            }
          }
        } catch {
          /* offline / CORS */
        }
      }

      if (price > 0) {
        out.set(it.ticker.toUpperCase(), price)
        if (it.isin) out.set(it.isin.toUpperCase(), price)
        if (it.moexSecid) out.set(it.moexSecid.toUpperCase(), price)
      }
    }),
  )

  return out
}
