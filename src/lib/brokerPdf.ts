import { parseAmount } from './money'

export type ParsedBrokerTrade = {
  date: string
  side: 'buy' | 'sell'
  ticker: string
  name: string
  quantity: number
  price: number
  fee: number
  dealSum: number
  importKey: string
}

export type ParsedBrokerPosition = {
  ticker: string
  name: string
  quantity: number
  isin?: string
  /** Исходный код актива из отчёта (для Мосбиржи) */
  moexSecid?: string
}

export type ParsedBrokerReport = {
  trades: ParsedBrokerTrade[]
  positions: ParsedBrokerPosition[]
  /** Исходящий остаток RUB из раздела 2 */
  cashRub?: number
}

function cleanSpaces(s: string) {
  return s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
}

function parseNum(raw: string): number {
  return Math.abs(parseAmount(raw.replace(/\s/g, '')))
}

/** SU26252RMFS5 → SU26252; тикеры акций как есть */
export function normalizeTicker(code: string): string {
  const c = code.replace(/\s/g, '').toUpperCase()
  const ofz = c.match(/^(SU\d{5})/)
  if (ofz) return ofz[1]
  return c
}

function splitNameTicker(raw: string): { name: string; ticker: string } {
  const s = cleanSpaces(raw)
  const ofz = s.match(/^(.*?)\s+(SU\d{5})\s*RMFS\d?\s*$/i)
  if (ofz) return { name: cleanSpaces(ofz[1]), ticker: normalizeTicker(ofz[2]) }

  const isinSplit = s.match(/^(.*?)\s+(RU000[A-Z0-9]+)\s*([0-9A-Z]{4,})\s*$/i)
  if (isinSplit) {
    return {
      name: cleanSpaces(isinSplit[1]),
      ticker: normalizeTicker(isinSplit[2] + isinSplit[3]),
    }
  }

  const isin = s.match(/^(.*?)\s+(RU000[A-Z0-9]{10,})\s*$/i)
  if (isin) return { name: cleanSpaces(isin[1]), ticker: normalizeTicker(isin[2]) }

  const eq = s.match(/^(.*?)\s+([A-Z]{1,6})\s*$/)
  if (eq) return { name: cleanSpaces(eq[1]) || eq[2], ticker: normalizeTicker(eq[2]) }

  return { name: s || 'Актив', ticker: normalizeTicker(s.slice(0, 12) || 'ASSET') }
}

function parseTrades(flat: string): ParsedBrokerTrade[] {
  const start = flat.search(/1\.1\s+Информация о совершенных|Отчет о сделках и операциях/i)
  let body = start >= 0 ? flat.slice(start) : flat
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

/** Раздел 3.1 — остатки бумаг на конец периода */
export function parseBrokerPositions(text: string): ParsedBrokerPosition[] {
  const flat = cleanSpaces(text)
  const start = flat.search(/3\.1\s+Движение по ценным бумагам/i)
  if (start < 0) return []
  let body = flat.slice(start)
  const end = body.search(/3\.2\s+Движение по производным|3\.3\s+Информация о позиционном|4\.1\s+Информация о ценных/i)
  if (end > 0) body = body.slice(0, end)

  // Name  CODE  ISIN  ТБанк  in  credit  debit  out  planned
  // ISIN РФ: RU + 10 символов (всего 12), напр. RU0009029540 / RU000A0JPNM1
  const re =
    /([А-Яа-яA-Za-z0-9][А-Яа-яA-Za-z0-9\s.«»"\-–—]{0,60}?)\s+([A-Z0-9]{1,20})\s+(RU[0-9A-Z]{10})\s+ТБанк\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/gi

  const map = new Map<string, ParsedBrokerPosition>()
  for (const m of body.matchAll(re)) {
    let name = cleanSpaces(m[1])
      .replace(/^3\.1\s+Движение по ценным бумагам инвестора\s+/i, '')
      .replace(/^.*?\d+\s+из\s+\d+\s+/i, '')
      .replace(/^.*?ISIN\s+/i, '')
      .trim()
    // пропускаем строки-заголовки
    if (!name || /наименование|входящий|исходящий|место хранения|код актива/i.test(name)) {
      continue
    }
    const code = m[2]
    const isin = m[3]
    const out = Number(m[7])
    const planned = Number(m[8])
    const quantity = Math.max(out, planned)
    if (!quantity) continue

    let ticker = normalizeTicker(code)
    // если код = ISIN, тикер = ISIN
    if (code === isin || /^RU000/i.test(code)) {
      ticker = normalizeTicker(isin)
    }
    const moexSecid = code.replace(/\s/g, '').toUpperCase()

    const prev = map.get(ticker)
    if (prev) {
      prev.quantity = Math.max(prev.quantity, quantity)
      if (name.length < prev.name.length) prev.name = name
      if (!prev.moexSecid) prev.moexSecid = moexSecid
      continue
    }
    map.set(ticker, { ticker, name, quantity, isin, moexSecid })
  }

  return [...map.values()]
}

/** Раздел 2 — исходящий остаток денежных средств RUB */
export function parseBrokerCash(text: string): number | undefined {
  const flat = cleanSpaces(text)
  const start = flat.search(/2\.\s+Операции с денежными средствами/i)
  if (start < 0) return undefined
  const body = flat.slice(start, start + 900)
  const m = body.match(
    /RUB\s+([\d\s]+[.,]\d{2})\s+([\d\s]+[.,]\d{2})\s+([\d\s]+[.,]\d{2})/i,
  )
  if (!m) return undefined
  // Валюта | Входящий | Исходящий | Плановый
  return parseNum(m[2])
}

export function parseBrokerReport(text: string): ParsedBrokerReport {
  const flat = cleanSpaces(text)
  if (!isBrokerReportText(flat)) return { trades: [], positions: [] }
  return {
    trades: parseTrades(flat),
    positions: parseBrokerPositions(flat),
    cashRub: parseBrokerCash(flat),
  }
}

/** @deprecated use parseBrokerReport */
export function parseBrokerReportText(text: string): ParsedBrokerTrade[] {
  return parseBrokerReport(text).trades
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

export function guessPrice(ticker: string, fromTrades?: number): number {
  if (fromTrades && fromTrades > 0) return fromTrades
  if (/^SU\d{5}$/i.test(ticker)) return 850
  if (/^RU000/i.test(ticker)) return 1000
  return 0
}
