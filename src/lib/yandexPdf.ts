import { parseAmount } from './money'
import type { ParsedRow } from './rows'
import { toIsoDateRu } from './tinkoffPdf'

const DATE = String.raw`\d{2}\.\d{2}\.\d{4}`
const AMOUNT = String.raw`([+–−-]?\s*[\d\s]+,\d{2})\s*₽`

const CARD_ROW = new RegExp(
  String.raw`^(.*?)\s+(${DATE})\s+(${DATE})(?:\s+(\*\d+))?\s+${AMOUNT}\s+${AMOUNT}$`,
)
const DEPOSIT_ROW = new RegExp(String.raw`^(.*?)\s+(${DATE})\s+${AMOUNT}$`)
const TIME_RE = /(?:^|\s)в\s+(\d{2}:\d{2})(?=\s|$)/

export function isYandexStatementText(text: string): boolean {
  return (
    /Выписка по договору/i.test(text) &&
    (/Яндекс Банк|Банковский сч[её]т|«Сейв»|"Сейв"/i.test(text) ||
      /Описание операции Дата и время Дата Карта/i.test(text) ||
      /Описание операции Дата операции Сумма в валюте/i.test(text))
  )
}

function signedAmount(raw: string): number {
  const normalized = raw.replace(/[–−]/g, '-')
  const value = Math.abs(parseAmount(normalized))
  if (!value) return 0
  return normalized.includes('-') ? -value : value
}

function skipLine(line: string): boolean {
  return (
    !line ||
    /^Выписка по договору/i.test(line) ||
    /^«/.test(line) ||
    /^"Сейв"/i.test(line) ||
    /^Входящий остаток/i.test(line) ||
    /^Исходящий остаток/i.test(line) ||
    /^Описание операции/i.test(line) ||
    /^операции обработки/i.test(line) ||
    /^МСК(?:\s|$)/i.test(line) ||
    /^Всего /i.test(line) ||
    /^Итого /i.test(line) ||
    /^С уважением/i.test(line) ||
    /^АО «Яндекс Банк»/i.test(line) ||
    /^Страница /i.test(line)
  )
}

function finishPayee(parts: string[]): { payee: string; time?: string } {
  let text = parts.join(' ').replace(/\s+/g, ' ').trim()
  const time = text.match(TIME_RE)?.[1]
  text = text.replace(TIME_RE, ' ').replace(/-\s+/g, '-').replace(/\s+/g, ' ').trim()
  return { payee: text || 'Операция', time }
}

/** Выписка по договору Яндекс Банка: карта или вклад «Сейв». */
export function parseYandexStatementText(text: string): ParsedRow[] {
  const lines = text
    .replace(/\u00a0/g, ' ')
    .split(/\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
  const card = /Описание операции Дата и время Дата Карта/i.test(text)
  const rows: ParsedRow[] = []
  let open: { date: string; amount: number; parts: string[] } | null = null

  const close = () => {
    if (!open) return
    const { payee, time } = finishPayee(open.parts)
    const iso = toIsoDateRu(open.date, time)
    if (iso && open.amount) rows.push({ date: iso, amount: open.amount, payee })
    open = null
  }

  for (const line of lines) {
    if (/^Исходящий остаток/i.test(line)) break
    if (skipLine(line)) continue

    const cardMatch = card ? line.match(CARD_ROW) : null
    const depositMatch = !card ? line.match(DEPOSIT_ROW) : null
    if (cardMatch) {
      close()
      open = {
        date: cardMatch[2],
        amount: signedAmount(cardMatch[6]),
        parts: [cardMatch[1]],
      }
      continue
    }
    if (depositMatch) {
      close()
      open = {
        date: depositMatch[2],
        amount: signedAmount(depositMatch[3]),
        parts: [depositMatch[1]],
      }
      continue
    }
    if (open) open.parts.push(line)
  }
  close()
  return rows
}
