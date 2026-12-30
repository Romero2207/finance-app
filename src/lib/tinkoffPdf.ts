import type { ParsedCsvRow } from './csv'
import { parseAmount } from './money'

/** Дата Тинькофф: 15.11.26 или 15.11.2026 (+ опционально время) */
export function toIsoDateRu(raw: string, time?: string): string | null {
  const s = raw.trim()
  const m = s.match(/^(\d{2})\.(\d{2})\.(\d{2}|\d{4})$/)
  if (!m) return null
  const [, d, mo, yRaw] = m
  const y = yRaw.length === 2 ? `20${yRaw}` : yRaw
  const t = time && /^\d{2}:\d{2}$/.test(time) ? time : '12:00'
  const [hh, mm] = t.split(':')
  return `${y}-${mo}-${d}T${hh}:${mm}:00`
}

const DATE = String.raw`\d{2}\.\d{2}\.(?:\d{4}|\d{2})`
const TIME = String.raw`\d{2}:\d{2}`
const AMOUNT = String.raw`[+-]?\s*[\d ]+[.,]\d{2}`

/**
 * Парсер текста из PDF-выписки Т‑Банка / Тинькофф.
 * pdf.js часто отдаёт всё одной строкой — ищем операции regex по всему тексту.
 * Старые выписки: дата без века. Справка о движении средств: дата 30.12.2026 и сумма со знаком.
 */
export function parseTinkoffStatementText(text: string): ParsedCsvRow[] {
  const flat = text
    .replace(/\r/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const rowRe = new RegExp(
    String.raw`(${DATE})(?:\s+(${TIME}))?\s+(${DATE})(?:\s+${TIME})?\s+(${AMOUNT})\s*₽\s+(${AMOUNT})\s*₽\s+`,
    'g',
  )

  const rows: ParsedCsvRow[] = []
  const matches = [...flat.matchAll(rowRe)]

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]
    const startDesc = (m.index ?? 0) + m[0].length
    const endDesc = i + 1 < matches.length ? (matches[i + 1].index ?? flat.length) : flat.length
    const desc = cleanPayee(flat.slice(startDesc, endDesc))

    const [, dateOp, time, , amountAccount] = m
    const iso = toIsoDateRu(dateOp, time)
    if (!iso) continue

    const signedRaw = amountAccount.trim()
    const value = Math.abs(parseAmount(signedRaw.replace(/^\+\s*/, '')))
    if (!value) continue

    rows.push({
      date: iso,
      amount: signedRaw.startsWith('-') ? -value : signedRaw.startsWith('+') ? value : -value,
      payee: desc || 'Операция',
    })
  }

  return rows
}

function cleanPayee(raw: string): string {
  return raw
    .replace(/\s+\d+\s+of\s+\d+\s*$/i, '')
    .replace(/\s+(?:Дата и время|Операции по карте|Баланс на|Пополнения:|Расходы:|С уважением|АО «ТБанк»).*$/i, '')
    .replace(/\s+\d[\d ]*,\d{2}\s*₽\s*$/u, '')
    .replace(/\s+(?:\d{4}|—)\s*$/u, '')
    .replace(/\s+/g, ' ')
    .replace(/\bRUS?\b$/i, '')
    .trim()
}
