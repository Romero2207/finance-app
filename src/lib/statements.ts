import { isBrokerReportText, parseBrokerReport, type ParsedBrokerReport } from './brokerPdf'
import { parseBankCsv } from './csv'
import { readTextFile } from './importer'
import { extractPdfText } from './pdfText'
import type { ParsedRow } from './rows'
import { parseTinkoffStatementText } from './tinkoffPdf'
import { isYandexStatementText, parseYandexStatementText } from './yandexPdf'

export const STATEMENT_ACCEPT = '.pdf,.csv,application/pdf,text/csv'

export type Statement =
  | { kind: 'bank'; source: 'csv' | 'pdf'; rows: ParsedRow[]; head: string }
  | { kind: 'broker'; report: ParsedBrokerReport }

export async function readStatement(file: File): Promise<Statement> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    let text: string
    try {
      text = await extractPdfText(file)
    } catch {
      throw new Error('Не получилось открыть этот PDF.')
    }
    if (isYandexStatementText(text)) {
      const rows = parseYandexStatementText(text)
      if (!rows.length) throw new Error('В выписке Яндекс Банка не нашлось операций.')
      return { kind: 'bank', source: 'pdf', rows, head: text.slice(0, 1500) }
    }
    const rows = parseTinkoffStatementText(text)
    // В обычной выписке тоже может встретиться «пополнение брокерского счёта».
    if (rows.length && !/Брокер:|Отчет о сделках и операциях/i.test(text.slice(0, 2500))) {
      return { kind: 'bank', source: 'pdf', rows, head: text.slice(0, 1500) }
    }
    if (isBrokerReportText(text) || /brokerskiy|брокерск/i.test(name)) {
      const report = parseBrokerReport(text)
      if (!report.trades.length && !report.positions.length) {
        throw new Error('В брокерском отчёте не нашлось сделок и бумаг.')
      }
      return { kind: 'broker', report }
    }
    if (/Выписка по сч[её]ту/i.test(text) && /ТБанк|Т-Банк|Тинькофф/i.test(text)) {
      throw new Error(
        'В ежемесячной выписке Т-Банка нет списка операций. Скачай справку о движении средств.',
      )
    }
    throw new Error(
      'Такую PDF-выписку пока не получается прочитать. Подходят справка Т-Банка, выписка Яндекс Банка и брокерский отчёт. Итог за месяц можно ввести вручную.',
    )
  }
  if (!name.endsWith('.csv') && !name.endsWith('.txt') && !file.type.includes('csv')) {
    throw new Error('Нужен файл PDF или CSV.')
  }
  const text = await readTextFile(file)
  let rows: ParsedRow[]
  try {
    rows = parseBankCsv(text)
  } catch {
    throw new Error('В файле не нашлось колонок с датой и суммой.')
  }
  if (!rows.length) throw new Error('В файле не нашлось операций.')
  return { kind: 'bank', source: 'csv', rows, head: text.slice(0, 1500) }
}

/** Файлы, выбранные на главном экране, передаются на экран загрузки. */
let pending: File[] = []
export function setPendingFiles(files: File[]) {
  pending = files
}
export function takePendingFiles(): File[] {
  const f = pending
  pending = []
  return f
}
