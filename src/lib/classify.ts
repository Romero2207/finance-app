import type { TransactionType } from '../types'

const TRANSFER_RE =
  /перевод\s*себе|перевод\s*между|между\s*своими|своим\s*счетам|между\s*счетами|на\s*свой\s*сч[её]т|со\s*своего\s*сч[её]та|пополнение\s*брокер|вывод\s*с\s*брокер|брокерск|инвесткопилк|инвестиционн\S*\s*сч[её]т|внутренн(ий|ие)\s*перевод|внутрибанковск\S*\s*перевод\s*с\s*договора|перев[её]л\s*себе|перевод\s*на\s*(вклад|накопительн)|пополнение\s*(вклада|накопительн)/i

export const BROKER_RE = /брокер|инвест/i

/** Похоже на перевод денег человеку или между банками. */
export const LOOKS_LIKE_TRANSFER_RE = /перевод|perevod|сбп|sbp|пополнение|клиенту/i

export type Classified = {
  type: TransactionType
  /** Для перевода без второго счёта: приход или уход по выписке */
  transferKind?: 'in' | 'out'
}

/** Определяет тип операции по описанию и знаку суммы из выписки */
export function classifyOperation(payee: string, signedAmount: number): Classified {
  if (TRANSFER_RE.test(payee || '')) {
    return {
      type: 'transfer',
      transferKind: signedAmount >= 0 ? 'in' : 'out',
    }
  }
  if (signedAmount >= 0) return { type: 'income' }
  return { type: 'expense' }
}

/** Поправить уже сохранённые «перевод себе» / брокер */
export function reclassifyTransaction(tx: {
  payee: string
  type: TransactionType
  transferKind?: 'in' | 'out'
  typeLocked?: boolean
}): Classified {
  if (tx.typeLocked || !TRANSFER_RE.test(tx.payee || '')) {
    return { type: tx.type, transferKind: tx.transferKind }
  }
  const transferKind = tx.transferKind || (tx.type === 'income' ? 'in' : 'out')
  return { type: 'transfer', transferKind }
}
