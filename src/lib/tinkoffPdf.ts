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

/**
 * Парсер текста из PDF-выписки Т‑Банка / Тинькофф.
 * pdf.js часто отдаёт всё одной строкой — ищем операции regex по всему тексту.
 */
export function parseTinkoffStatementText(text: string): ParsedCsvRow[] {
  const flat = text
    .replace(/\r/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const rowRe =
    /(\d{2}\.\d{2}\.\d{2})(?:\s+(\d{2}:\d{2}))?\s+(\d{2}\.\d{2}\.\d{2})\s+(\+?\s*[\d ]+[.,]\d{2})\s*₽\s+(\+?\s*[\d ]+[.,]\d{2})\s*₽\s+/g

  const rows: ParsedCsvRow[] = []
  const matches = [...flat.matchAll(rowRe)]

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]
    const startDesc = (m.index ?? 0) + m[0].length
    const endDesc = i + 1 < matches.length ? (matches[i + 1].index ?? flat.length) : flat.length
    let desc = flat.slice(startDesc, endDesc).trim()
    // обрезаем хвосты вроде «1 of 3», заголовков следующей секции
    desc = desc
      .replace(/\s+\d+\s+of\s+\d+\s*$/i, '')
      .replace(/\s+(Дата и время|Операции по карте|Баланс на).*$/i, '')
      .replace(/\s+/g, ' ')
      .replace(/\bRUS?\b$/i, '')
      .trim()

    const [, dateOp, time, , amountAccount] = m
    const iso = toIsoDateRu(dateOp, time)
    if (!iso) continue

    const signedRaw = amountAccount.trim()
    const positive = signedRaw.startsWith('+')
    const value = Math.abs(parseAmount(signedRaw.replace(/^\+\s*/, '')))
    if (!value) continue

    rows.push({
      date: iso,
      amount: positive ? value : -value,
      payee: desc || 'Операция',
    })
  }

  return rows
}
