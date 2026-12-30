import type { Account, AppData, Transaction } from '../types'
import { guessCategory } from './categories'
import { BROKER_RE, classifyOperation, LOOKS_LIKE_TRANSFER_RE } from './classify'
import { importHash } from './hash'
import { newId } from './id'
import type { ParsedRow } from './rows'

export interface ImportResult {
  data: AppData
  added: number
  skipped: number
  replacedTotals: number
  pairedTransfers: number
}

/** Хеши строк выписки. Одинаковые покупки в один день различаются порядковым номером. */
export function rowHashes(accountId: string, rows: ParsedRow[]): string[] {
  const seen = new Map<string, number>()
  return rows.map((row) => {
    const base = importHash({ date: row.date, amount: row.amount, payee: row.payee, accountId })
    const n = seen.get(base) || 0
    seen.set(base, n + 1)
    return n ? `${base}#${n}` : base
  })
}

export function countNewRows(data: AppData, accountId: string, rows: ParsedRow[]): number {
  const existing = new Set(data.transactions.map((t) => t.importHash))
  return rowHashes(accountId, rows).filter((h) => !existing.has(h)).length
}

/** Месяцы, за которые у этого счёта уже есть итог, введённый вручную. */
export function monthsWithTotals(data: AppData, accountId: string, rows: ParsedRow[]): string[] {
  const months = new Set(rows.map((r) => r.date.slice(0, 7)))
  const hit = new Set<string>()
  for (const t of data.transactions) {
    const m = t.date.slice(0, 7)
    if (t.monthlyTotal && t.accountId === accountId && months.has(m)) hit.add(m)
  }
  return [...hit].sort()
}

function direction(t: Transaction): 'in' | 'out' {
  if (t.type === 'transfer') return t.transferKind === 'in' ? 'in' : 'out'
  return t.type === 'income' ? 'in' : 'out'
}

function isPairable(t: Transaction): boolean {
  if (t.monthlyTotal || t.typeLocked || t.toAccountId) return false
  if (t.source !== 'csv' && t.source !== 'pdf') return false
  return t.type === 'transfer' || LOOKS_LIKE_TRANSFER_RE.test(`${t.payee} ${t.note || ''}`)
}

/**
 * Ищет переводы между своими банками: ушло с одного счёта и в тот же
 * или соседний день пришло ровно столько же на другой.
 */
function pairOwnTransfers(txs: Transaction[], freshIds: Set<string>) {
  const byAmount = new Map<string, Transaction[]>()
  for (const t of txs) {
    if (!isPairable(t)) continue
    const k = t.amount.toFixed(2)
    const list = byAmount.get(k)
    if (list) list.push(t)
    else byAmount.set(k, [t])
  }
  const paired = new Map<string, 'in' | 'out'>()
  const used = new Set<string>()
  let pairs = 0
  for (const list of byAmount.values()) {
    if (list.length < 2) continue
    const outs = list.filter((t) => direction(t) === 'out')
    const ins = list.filter((t) => direction(t) === 'in')
    for (const o of outs) {
      const to = new Date(o.date).getTime()
      let best: Transaction | undefined
      let bestGap = 36 * 3600 * 1000
      for (const i of ins) {
        if (used.has(i.id) || i.accountId === o.accountId) continue
        const gap = Math.abs(new Date(i.date).getTime() - to)
        if (gap <= bestGap) {
          best = i
          bestGap = gap
        }
      }
      if (!best) continue
      used.add(best.id)
      paired.set(o.id, 'out')
      paired.set(best.id, 'in')
      if (freshIds.has(o.id) || freshIds.has(best.id)) {
        if (o.type !== 'transfer' || best.type !== 'transfer') pairs++
      } else {
        paired.delete(o.id)
        paired.delete(best.id)
      }
    }
  }
  const next = txs.map((t) => {
    const dir = paired.get(t.id)
    return dir ? { ...t, type: 'transfer' as const, transferKind: dir, categoryId: undefined } : t
  })
  return { next, pairs }
}

export function applyImport(
  prev: AppData,
  accountId: string,
  rows: ParsedRow[],
  source: 'csv' | 'pdf',
  replaceTotals = true,
): ImportResult {
  const existing = new Set(prev.transactions.map((t) => t.importHash))
  const hashes = rowHashes(accountId, rows)
  const brokerId = prev.accounts.find((a) => a.kind === 'broker')?.id
  const fresh: Transaction[] = []
  let skipped = 0

  rows.forEach((row, i) => {
    if (existing.has(hashes[i])) {
      skipped++
      return
    }
    const c = classifyOperation(row.payee, row.amount)
    const toBroker =
      c.type === 'transfer' &&
      c.transferKind === 'out' &&
      BROKER_RE.test(row.payee) &&
      brokerId !== accountId
    fresh.push({
      id: newId(),
      date: row.date,
      amount: Math.abs(row.amount),
      type: c.type,
      transferKind: c.transferKind,
      accountId,
      toAccountId: toBroker ? brokerId : undefined,
      payee: row.payee,
      note: row.note,
      categoryId: guessCategory(row.payee, c.type, prev.categories, prev.rules, row.note),
      importHash: hashes[i],
      source,
    })
  })

  const drop = new Set(replaceTotals && fresh.length ? monthsWithTotals(prev, accountId, rows) : [])
  const kept = prev.transactions.filter(
    (t) => !(t.monthlyTotal && t.accountId === accountId && drop.has(t.date.slice(0, 7))),
  )
  const { next, pairs } = pairOwnTransfers([...fresh, ...kept], new Set(fresh.map((t) => t.id)))

  return {
    data: {
      ...prev,
      transactions: next,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, lastImportAt: new Date().toISOString() } : a,
      ),
    },
    added: fresh.length,
    skipped,
    replacedTotals: prev.transactions.length - kept.length,
    pairedTransfers: pairs,
  }
}

export interface ManualTotal {
  accountId: string
  type: 'income' | 'expense'
  amount: number
  categoryId?: string
}

/** Заменяет введённые вручную итоги месяца. */
export function applyManualTotals(prev: AppData, month: string, totals: ManualTotal[]): AppData {
  const kept = prev.transactions.filter((t) => !(t.monthlyTotal && t.date.startsWith(month)))
  const fresh: Transaction[] = totals
    .filter((t) => t.amount > 0)
    .map((t) => {
      const cat = prev.categories.find((c) => c.id === t.categoryId)
      return {
        id: newId(),
        date: `${month}-01T12:00:00`,
        amount: t.amount,
        type: t.type,
        accountId: t.accountId,
        categoryId: t.categoryId,
        payee: cat ? `${cat.name} за месяц` : t.type === 'income' ? 'Доход за месяц' : 'Расходы за месяц',
        source: 'manual',
        monthlyTotal: true,
        typeLocked: true,
      }
    })
  return { ...prev, transactions: [...fresh, ...kept] }
}

export interface BankGuess {
  /** Уже существующий счёт, если банк узнали. */
  accountId: string
  /** Название, которое можно дать новому счёту. */
  name: string
  bank?: Account['bank']
}

const KNOWN_BANKS: { name: string; bank: Account['bank']; re: RegExp }[] = [
  { name: 'Яндекс', bank: 'yandex', re: /yandex|яндекс|я\.?пэй|yapay/i },
  { name: 'Тинькофф', bank: 'tinkoff', re: /tinkoff|t-?bank|тинькофф|т-?банк|^operations/i },
  { name: 'Сбер', bank: 'other', re: /sber|сбер/i },
  { name: 'Альфа', bank: 'other', re: /alfa|альфа/i },
  { name: 'ВТБ', bank: 'other', re: /vtb|втб/i },
  { name: 'Газпромбанк', bank: 'other', re: /gazprom|газпром/i },
  { name: 'Райффайзен', bank: 'other', re: /raiff|райф/i },
  { name: 'Озон Банк', bank: 'other', re: /ozon.?bank|озон.?банк/i },
  { name: 'Совкомбанк', bank: 'other', re: /sovcom|совком/i },
  { name: 'ПСБ', bank: 'other', re: /\bpsb\b|псб|промсвязь/i },
]

function findCard(accounts: Account[], hint: { name: string; bank?: Account['bank'] }) {
  const cards = accounts.filter((a) => a.kind !== 'broker')
  if (hint.bank === 'tinkoff' || hint.bank === 'yandex') {
    const byBank = cards.find((a) => a.bank === hint.bank)
    if (byBank) return byBank.id
  }
  const key = hint.name.trim().toLowerCase()
  return cards.find((a) => a.name.toLowerCase() === key || (key.length > 2 && a.name.toLowerCase().includes(key)))?.id || ''
}

/** Угадывает банк по имени файла и его содержимому. Новый счёт сам не создаёт. */
export function guessBank(
  accounts: Account[],
  fileName: string,
  text: string,
  source: 'csv' | 'pdf',
): BankGuess {
  const name = fileName.toLowerCase()
  const head = text.slice(0, 1500)
  const cards = accounts.filter((a) => a.kind !== 'broker')

  for (const a of cards) {
    if (a.name.length > 2 && name.includes(a.name.toLowerCase())) {
      return { accountId: a.id, name: a.name, bank: a.bank }
    }
  }

  const known =
    KNOWN_BANKS.find((b) => b.re.test(name)) ||
    (source === 'csv' && /сумма платежа|номер карты/i.test(head) && /кэшбэк|mcc/i.test(head)
      ? KNOWN_BANKS.find((b) => b.bank === 'tinkoff')
      : undefined) ||
    (/яндекс банк|yandex bank|выписка по договору/i.test(head) ||
    /описание операции дата и время дата карта|описание операции дата операции сумма в валюте/i.test(head)
      ? KNOWN_BANKS.find((b) => b.bank === 'yandex')
      : undefined) ||
    // PDF Т-Банка: справка о движении средств и старая выписка.
    (source === 'pdf' ? KNOWN_BANKS.find((b) => b.bank === 'tinkoff') : undefined)

  if (known) {
    return { accountId: findCard(accounts, known), name: known.name, bank: known.bank }
  }
  if (cards.length === 1) return { accountId: cards[0].id, name: cards[0].name, bank: cards[0].bank }
  return { accountId: '', name: '' }
}

export function guessAccount(
  accounts: Account[],
  fileName: string,
  text: string,
  source: 'csv' | 'pdf',
): string {
  return guessBank(accounts, fileName, text, source).accountId
}

/** Т-Банк часто выгружает CSV в кодировке windows-1251. */
export async function readTextFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('windows-1251').decode(buf)
  }
}
