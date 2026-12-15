import { parseAmount } from './money'

export type ParsedBrokerTrade = {
  date: string
  side: 'buy' | 'sell'
  ticker: string
  name: string
  quantity: number
  /** Цена за штуку в рублях */
  price: number
  fee: number
  dealSum: number
  importKey: string
}

function cleanSpaces(s: string) {
  return s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
}

function parseNum(raw: string): number {
  return Math.abs(parseAmount(raw.replace(/\s/g, '')))
}

function splitNameTicker(raw: string): { name: string; ticker: string } {
  const s = cleanSpaces(raw)
  const ofz = s.match(/^(.*?)\s+(SU\d{5})\s*RMFS\d?\s*$/i)
  if (ofz) return { name: cleanSpaces(ofz[1]), ticker: ofz[2].toUpperCase() }

  const isinSplit = s.match(/^(.*?)\s+(RU000[A-Z0-9]+)\s*([0-9A-Z]{4,})\s*$/i)
  if (isinSplit) {
    return {
      name: cleanSpaces(isinSplit[1]),
      ticker: (isinSplit[2] + isinSplit[3]).toUpperCase().replace(/\s/g, ''),
    }
  }

  const isin = s.match(/^(.*?)\s+(RU000[A-Z0-9]{10,})\s*$/i)
  if (isin) return { name: cleanSpaces(isin[1]), ticker: isin[2].toUpperCase() }

  const eq = s.match(/^(.*?)\s+([A-Z]{1,6})\s*$/)
  if (eq) return { name: cleanSpaces(eq[1]) || eq[2], ticker: eq[2].toUpperCase() }

  return { name: s || 'Актив', ticker: (s.slice(0, 12) || 'ASSET').toUpperCase() }
}

/**
 * Парсер брокерского отчёта Т‑Банка / Т‑Инвестиций.
 * Сделки ММВБ Покупка/Продажа до раздела «2. Операции с денежными средствами».
 */
export function parseBrokerReportText(text: string): ParsedBrokerTrade[] {
  const flat = cleanSpaces(text)
  if (!isBrokerReportText(flat)) return []

  const start = flat.search(/1\.1\s+Информация о совершенных|Отчет о сделках и операциях/i)
  let body = start >= 0 ? flat.slice(start) : flat
  // Не режем на 1.2 — сделки 1.1 часто переносятся на следующую страницу после заголовка 1.2
  const end = body.search(/2\.\s+Операции с денежными средствами/i)
  if (end > 0) body = body.slice(0, end)

  const startRe =
    /(\d{2}\.\d{2}\.\d{4})\s+(\d{2}:\d{2}:\d{2})\s+ММВБ\s+(Покупка|Продажа)\s+/gi
  const matches = [...body.matchAll(startRe)]
  const trades: ParsedBrokerTrade[] = []

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]
    const chunkStart = (m.index ?? 0) + m[0].length
    const chunkEnd = i + 1 < matches.length ? (matches[i + 1].index ?? body.length) : body.length
    const chunk = body.slice(chunkStart, chunkEnd)

    const head = chunk.match(/^(.+?)\s+(?=[\d.,]+\s*%|[\d\s.,]+\s*RUB)/i)
    const assetRaw = head?.[1] || chunk.slice(0, 80)
    const { name, ticker } = splitNameTicker(assetRaw)

    const nums = [...chunk.matchAll(/(\d[\d\s]*[.,]\d{2})/g)].map((x) => parseNum(x[1]))
    // [цена, кол-во, сумма без НКД, НКД, сумма сделки, ком.брокера, ком.биржи, ком.клир]
    if (nums.length < 5) continue

    const quantity = nums[1]
    const sumNoNkd = nums[2]
    const dealSum = nums[4]
    const fee = (nums[5] || 0) + (nums[6] || 0) + (nums[7] || 0)
    if (!quantity || !dealSum) continue

    const isPercent = /\d+[.,]\d+\s*%/.test(chunk.slice(0, 120))
    const priceRub = isPercent ? sumNoNkd / quantity : dealSum / quantity

    const [dd, mm, yyyy] = m[1].split('.')
    const iso = `${yyyy}-${mm}-${dd}T${m[2]}`
    const side = m[3].toLowerCase().startsWith('прод') ? 'sell' : 'buy'
    const importKey = [iso.slice(0, 19), side, ticker, String(quantity), dealSum.toFixed(2)].join(
      '|',
    )

    trades.push({
      date: iso,
      side,
      ticker,
      name: name || ticker,
      quantity,
      price: Math.round(priceRub * 100) / 100,
      fee: Math.round(fee * 100) / 100,
      dealSum,
      importKey,
    })
  }

  return trades
}

export function isBrokerReportText(text: string): boolean {
  const t = text.slice(0, 2500)
  return (
    /Брокер:/i.test(t) ||
    /совершенных и исполненных сделках/i.test(t) ||
    /Отчет о сделках и операциях/i.test(t) ||
    /брокерск/i.test(t)
  )
}
