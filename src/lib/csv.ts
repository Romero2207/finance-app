import { parseAmount } from './money'
import type { ParsedRow } from './rows'

export type ParsedCsvRow = ParsedRow

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (ch === sep && !inQuotes) {
      out.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

function detectSep(header: string): string {
  const semis = (header.match(/;/g) || []).length
  const commas = (header.match(/,/g) || []).length
  return semis >= commas ? ';' : ','
}

function toIsoDate(raw: string): string | null {
  const s = raw.trim()
  const m1 = s.match(/^(\d{2})\.(\d{2})\.(\d{4}|\d{2})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/)
  if (m1) {
    const [, d, mo, yRaw, hh = '12', mm = '00'] = m1
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw
    return `${y}-${mo}-${d}T${hh}:${mm}:00`
  }
  const m2 = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m2) return `${m2[1]}-${m2[2]}-${m2[3]}T12:00:00`
  return null
}

function findCol(headers: string[], candidates: string[]): number {
  const lower = headers.map((h) => h.toLowerCase().replace(/"/g, ''))
  for (const c of candidates) {
    const i = lower.findIndex((h) => h.includes(c))
    if (i >= 0) return i
  }
  return -1
}

/** Универсальный парсер: Тинькофф / Яндекс / похожие выгрузки */
export function parseBankCsv(text: string): ParsedCsvRow[] {
  const cleaned = text.replace(/^\uFEFF/, '')
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return []

  const sep = detectSep(lines[0])
  const headers = splitCsvLine(lines[0], sep)

  const dateIdx = findCol(headers, ['дата операции', 'дата платежа', 'date', 'дата'])
  // «Сумма платежа» у Т-Банка всегда в рублях, даже для покупок в валюте.
  const amountIdx = findCol(headers, ['сумма платежа', 'сумма операции', 'amount', 'сумма'])
  const payeeIdx = findCol(headers, [
    'описание',
    'merchant',
    'название',
    'контрагент',
    'payee',
    'назначение',
  ])
  const statusIdx = findCol(headers, ['статус', 'status'])
  const categoryIdx = findCol(headers, ['категория'])

  if (dateIdx < 0 || amountIdx < 0) {
    throw new Error('Не нашёл колонки даты и суммы. Проверьте, что это выписка банка.')
  }

  const rows: ParsedCsvRow[] = []
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], sep)
    if (cols.length < 2) continue

    if (statusIdx >= 0) {
      const st = (cols[statusIdx] || '').toLowerCase()
      if (st && !st.includes('ok') && !st.includes('успеш') && !st.includes(' выполнен')) {
        if (st.includes('fail') || st.includes('отмен') || st.includes('error')) continue
      }
    }

    const date = toIsoDate(cols[dateIdx] || '')
    if (!date) continue

    let amount = parseAmount(cols[amountIdx] || '0')
    if (!amount) continue

    const payee =
      (payeeIdx >= 0 ? cols[payeeIdx] : '') ||
      (categoryIdx >= 0 ? cols[categoryIdx] : '') ||
      'Операция'

    rows.push({
      date,
      amount,
      payee: payee.replace(/^"|"$/g, '').trim(),
      note: categoryIdx >= 0 ? cols[categoryIdx] : undefined,
    })
  }

  return rows
}
