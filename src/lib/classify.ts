import type { TransactionType } from '../types'

const TRANSFER_RE =
  /перевод\s*себе|перевод\s*между|между\s*своими|своим\s*счетам|пополнение\s*брокер|вывод\s*с\s*брокер|внутренн(ий|ие)\s*перевод|перев[её]л\s*себе/i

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
}): Classified {
  if (!TRANSFER_RE.test(tx.payee || '')) {
    return { type: tx.type, transferKind: tx.transferKind }
  }
  const transferKind =
    tx.transferKind ||
    (tx.type === 'income' ? 'in' : 'out')
  return { type: 'transfer', transferKind }
}
