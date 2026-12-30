export type AccountKind = 'card' | 'cash' | 'deposit' | 'broker'

export type TransactionType = 'expense' | 'income' | 'transfer'

export interface Account {
  id: string
  name: string
  kind: AccountKind
  bank?: 'tinkoff' | 'yandex' | 'other'
  currency: 'RUB'
  balance: number
  includeInNetWorth: boolean
  lastImportAt?: string
  reminderDays: number
}

export interface Category {
  id: string
  name: string
  kind: 'expense' | 'income'
  color: string
  /** Обязательная трата (жильё, продукты и т.п.) */
  essential?: boolean
}

export interface Transaction {
  id: string
  date: string
  amount: number
  type: TransactionType
  accountId: string
  toAccountId?: string
  /** Перевод по выписке без пары счетов */
  transferKind?: 'in' | 'out'
  categoryId?: string
  payee: string
  note?: string
  importHash?: string
  source?: 'manual' | 'csv' | 'pdf' | 'screenshot'
  /** Итог за месяц, введённый вручную одной суммой */
  monthlyTotal?: boolean
  /** Пользователь сам выбрал тип операции — автоопределение его не меняет */
  typeLocked?: boolean
}

export interface CategoryRule {
  id: string
  pattern: string
  categoryId: string
  hits: number
}

export interface Security {
  id: string
  ticker: string
  name: string
  currency: 'RUB'
  lastPrice: number
  priceUpdatedAt?: string
  isin?: string
  /** Код на Мосбирже, напр. SU26252RMFS5 */
  moexSecid?: string
}

export type TradeSide = 'buy' | 'sell' | 'dividend' | 'deposit' | 'withdraw'

export interface Trade {
  id: string
  date: string
  securityId?: string
  side: TradeSide
  quantity: number
  price: number
  fee: number
  accountId: string
  note?: string
  importHash?: string
}

export interface AppSettings {
  reminderHour: number
  reminderEnabled: boolean
  currency: 'RUB'
}

export interface Profile {
  name: string
  phone: string
}

export interface AppData {
  version: 1
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  rules: CategoryRule[]
  securities: Security[]
  trades: Trade[]
  settings: AppSettings
  profile?: Profile
}
