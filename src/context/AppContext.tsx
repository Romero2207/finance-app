import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { exportBackup, loadData, parseBackup, resetData, saveData } from '../data/store'
import { native } from '../lib/native'
import { createDemoData } from '../data/demo'
import { latestMonth } from '../lib/analysis'
import { guessCategory } from '../lib/categories'
import { applyImport, applyManualTotals, type ImportResult, type ManualTotal } from '../lib/importer'
import type { ParsedRow } from '../lib/rows'
import { newId } from '../lib/id'
import { computeHoldings, portfolioTotals } from '../lib/portfolio'
import { extractPattern, learnRule } from '../lib/rules'
import {
  guessPrice,
  normalizeTicker,
  type ParsedBrokerReport,
} from '../lib/brokerPdf'
import { fetchMoexPrices } from '../lib/moex'
import type {
  Account,
  AppData,
  Category,
  Profile,
  Security,
  Trade,
  Transaction,
} from '../types'

interface AppContextValue {
  data: AppData
  holdings: ReturnType<typeof computeHoldings>
  portfolio: ReturnType<typeof portfolioTotals>
  netWorth: number
  monthExpense: number
  monthIncome: number
  importDue: Account[]
  addTransaction: (tx: Omit<Transaction, 'id'> & { id?: string }) => void
  updateTransaction: (id: string, patch: Partial<Transaction>) => void
  removeTransaction: (id: string) => void
  addAccount: (account: Omit<Account, 'id'> & { id?: string }) => string
  updateAccount: (id: string, patch: Partial<Account>) => void
  importRows: (
    accountId: string,
    rows: ParsedRow[],
    source?: 'csv' | 'pdf',
    replaceTotals?: boolean,
  ) => Omit<ImportResult, 'data'>
  saveManualTotals: (month: string, totals: ManualTotal[]) => void
  setOwnTransfer: (txId: string, own: boolean) => void
  month: string
  setMonth: (month: string) => void
  demo: boolean
  startDemo: () => void
  stopDemo: () => void
  addSecurity: (s: Omit<Security, 'id'> & { id?: string }) => void
  updateSecurity: (id: string, patch: Partial<Security>) => void
  addTrade: (t: Omit<Trade, 'id'> & { id?: string }) => void
  /** Возвращает число других операций, которым тоже назначена статья. */
  setCategory: (txId: string, categoryId: string) => number
  addCategory: (c: Omit<Category, 'id'> & { id?: string }) => void
  saveProfile: (profile: Profile) => void
  storageError: boolean
  downloadBackup: () => void
  restoreBackup: (raw: string) => void
  resetDemo: () => void
  markImported: (accountId: string) => void
  importBrokerTrades: (
    accountId: string,
    report: ParsedBrokerReport,
  ) => { added: number; skipped: number; positions: number }
  refreshPrices: () => Promise<{ updated: number }>
}

const AppContext = createContext<AppContextValue | null>(null)

function recalcBalances(data: AppData): AppData {
  const balances = new Map(data.accounts.map((a) => [a.id, 0]))
  for (const tx of data.transactions) {
    const amount = Math.abs(tx.amount)
    if (tx.type === 'expense') {
      balances.set(tx.accountId, (balances.get(tx.accountId) || 0) - amount)
    } else if (tx.type === 'income') {
      balances.set(tx.accountId, (balances.get(tx.accountId) || 0) + amount)
    } else if (tx.type === 'transfer') {
      if (tx.toAccountId) {
        balances.set(tx.accountId, (balances.get(tx.accountId) || 0) - amount)
        balances.set(tx.toAccountId, (balances.get(tx.toAccountId) || 0) + amount)
      } else if (tx.transferKind === 'in') {
        balances.set(tx.accountId, (balances.get(tx.accountId) || 0) + amount)
      } else {
        balances.set(tx.accountId, (balances.get(tx.accountId) || 0) - amount)
      }
    }
  }

  // Счета с абсолютным кэшем из брокерского отчёта (cash|…)
  const cashOverride = new Map<string, number>()
  for (const t of data.trades) {
    if (t.importHash?.startsWith('cash|') && t.side === 'deposit') {
      cashOverride.set(t.accountId, t.price)
    }
  }

  // Broker cash from deposits/withdrawals / deals (не из корректировок остатка 3.1)
  for (const t of data.trades) {
    if (t.importHash?.startsWith('pos|')) continue
    if (t.importHash?.startsWith('cash|')) continue
    // Если есть остаток из отчёта — сделки не крутят кэш (иначе двойной учёт)
    if (cashOverride.has(t.accountId) && (t.side === 'buy' || t.side === 'sell' || t.side === 'dividend')) {
      continue
    }
    if (t.side === 'deposit') {
      balances.set(t.accountId, (balances.get(t.accountId) || 0) + t.price)
    } else if (t.side === 'withdraw') {
      balances.set(t.accountId, (balances.get(t.accountId) || 0) - t.price)
    } else if (t.side === 'buy') {
      balances.set(
        t.accountId,
        (balances.get(t.accountId) || 0) - (t.quantity * t.price + t.fee),
      )
    } else if (t.side === 'sell' || t.side === 'dividend') {
      balances.set(
        t.accountId,
        (balances.get(t.accountId) || 0) + t.quantity * t.price - t.fee,
      )
    }
  }

  for (const [accountId, cash] of cashOverride) {
    balances.set(accountId, cash)
  }

  return {
    ...data,
    accounts: data.accounts.map((a) => ({
      ...a,
      balance: balances.get(a.id) ?? a.balance,
    })),
  }
}

function kindIds(d: AppData, type: Transaction['type']) {
  return new Set(d.categories.filter((c) => c.kind === type).map((c) => c.id))
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadData())
  // Свежие данные нужны сразу, когда подряд загружается несколько выписок.
  const dataRef = useRef(data)
  const realRef = useRef<AppData | null>(null)
  const [demo, setDemo] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const [pickedMonth, setMonth] = useState<string | null>(null)
  const month = pickedMonth || latestMonth(data.transactions)

  const replace = useCallback((next: AppData) => {
    dataRef.current = next
    if (!realRef.current) setStorageError(!saveData(next))
    setData(next)
  }, [])

  const commit = useCallback(
    (updater: (prev: AppData) => AppData) => {
      replace(recalcBalances(updater(dataRef.current)))
    },
    [replace],
  )

  const holdings = useMemo(
    () => computeHoldings(data.securities, data.trades),
    [data.securities, data.trades],
  )
  const portfolio = useMemo(() => portfolioTotals(holdings), [holdings])

  const cashNet = data.accounts
    .filter((a) => a.includeInNetWorth)
    .reduce((s, a) => s + a.balance, 0)
  const netWorth = cashNet + portfolio.market

  const now = new Date()
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const monthTx = data.transactions.filter((t) => t.date.startsWith(ym))
  const monthExpense = monthTx
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + Math.abs(t.amount), 0)
  const monthIncome = monthTx
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + Math.abs(t.amount), 0)

  const importDue = data.accounts.filter((a) => {
    if (!a.reminderDays) return false
    if (!a.lastImportAt) return true
    const last = new Date(a.lastImportAt).getTime()
    const days = (Date.now() - last) / (1000 * 60 * 60 * 24)
    return days >= a.reminderDays
  })

  const value: AppContextValue = {
    data,
    holdings,
    portfolio,
    netWorth,
    monthExpense,
    monthIncome,
    importDue,
    month,
    setMonth,
    demo,
    startDemo: () => {
      if (realRef.current) return
      realRef.current = dataRef.current
      setDemo(true)
      setMonth(null)
      replace(recalcBalances(createDemoData()))
    },
    stopDemo: () => {
      const real = realRef.current
      if (!real) return
      realRef.current = null
      setDemo(false)
      setMonth(null)
      replace(real)
    },
    saveManualTotals: (m, totals) => {
      commit((prev) => applyManualTotals(prev, m, totals))
      setMonth(m)
    },
    setOwnTransfer: (txId, own) => {
      commit((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => {
          if (t.id !== txId) return t
          const incoming = t.type === 'transfer' ? t.transferKind === 'in' : t.type === 'income'
          if (own) {
            return { ...t, type: 'transfer', transferKind: incoming ? 'in' : 'out', categoryId: undefined, typeLocked: true }
          }
          const type = incoming ? 'income' : 'expense'
          return {
            ...t,
            type,
            transferKind: undefined,
            toAccountId: undefined,
            typeLocked: true,
            categoryId: guessCategory(t.payee, type, prev.categories, prev.rules, t.note),
          }
        }),
      }))
    },
    addTransaction: (tx) => {
      commit((prev) => {
        let rules = prev.rules
        let categoryId = tx.categoryId
        if (categoryId && tx.payee && !prev.categories.some((c) => c.name === tx.payee)) {
          rules = learnRule(rules, tx.payee, categoryId, kindIds(prev, tx.type))
        } else if (!categoryId && tx.payee) {
          categoryId = guessCategory(tx.payee, tx.type, prev.categories, rules)
        }
        const next: Transaction = {
          ...tx,
          id: tx.id || newId(),
          categoryId,
          amount: Math.abs(tx.amount),
        }
        return { ...prev, rules, transactions: [next, ...prev.transactions] }
      })
    },
    updateTransaction: (id, patch) => {
      commit((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === id ? { ...t, ...patch } : t,
        ),
      }))
    },
    removeTransaction: (id) => {
      commit((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
      }))
    },
    addAccount: (account) => {
      const id = account.id || newId()
      commit((prev) => ({
        ...prev,
        accounts: [...prev.accounts, { ...account, id }],
      }))
      return id
    },
    updateAccount: (id, patch) => {
      commit((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }))
    },
    importRows: (accountId, rows, source = 'csv', replaceTotals = true) => {
      const { data: next, ...res } = applyImport(dataRef.current, accountId, rows, source, replaceTotals)
      replace(recalcBalances(next))
      return res
    },
    addSecurity: (s) => {
      commit((prev) => ({
        ...prev,
        securities: [...prev.securities, { ...s, id: s.id || newId() }],
      }))
    },
    updateSecurity: (id, patch) => {
      commit((prev) => ({
        ...prev,
        securities: prev.securities.map((s) =>
          s.id === id
            ? {
                ...s,
                ...patch,
                priceUpdatedAt: patch.lastPrice != null ? new Date().toISOString() : s.priceUpdatedAt,
              }
            : s,
        ),
      }))
    },
    addTrade: (t) => {
      commit((prev) => ({
        ...prev,
        trades: [{ ...t, id: t.id || newId() }, ...prev.trades],
      }))
    },
    setCategory: (txId, categoryId) => {
      const prev = dataRef.current
      const tx = prev.transactions.find((t) => t.id === txId)
      if (!tx) return 0
      const generic = ['Операция', 'Расход', 'Доход', 'Перевод'].includes(tx.payee)
      const key = tx.monthlyTotal || generic ? '' : extractPattern(tx.payee)
      const rules = key && categoryId ? learnRule(prev.rules, tx.payee, categoryId, kindIds(prev, tx.type)) : prev.rules
      let others = 0
      const transactions = prev.transactions.map((t) => {
        if (t.id === txId) return { ...t, categoryId: categoryId || undefined, typeLocked: true }
        if (
          key &&
          categoryId &&
          !t.monthlyTotal &&
          t.type === tx.type &&
          t.categoryId === tx.categoryId &&
          extractPattern(t.payee) === key
        ) {
          others++
          return { ...t, categoryId }
        }
        return t
      })
      replace({ ...prev, rules, transactions })
      return others
    },
    addCategory: (c) => {
      commit((prev) => ({
        ...prev,
        categories: [...prev.categories, { ...c, id: c.id || newId() }],
      }))
    },
    storageError,
    saveProfile: (profile) => {
      commit((prev) => ({ ...prev, profile }))
    },
    downloadBackup: () => {
      const name = `svodka-backup-${new Date().toISOString().slice(0, 10)}.json`
      const json = exportBackup(dataRef.current)
      const bridge = native()
      if (bridge) {
        bridge.saveFile(name, json)
        return
      }
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    },
    restoreBackup: (raw) => {
      const parsed = parseBackup(raw)
      setMonth(null)
      replace(recalcBalances({ ...parsed, profile: parsed.profile ?? dataRef.current.profile }))
    },
    resetDemo: () => {
      if (realRef.current) return
      setMonth(null)
      replace(resetData(dataRef.current.profile))
    },
    markImported: (accountId) => {
      commit((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === accountId ? { ...a, lastImportAt: new Date().toISOString() } : a,
        ),
      }))
    },
    importBrokerTrades: (accountId, report) => {
      let added = 0
      let skipped = 0
      let positionsSynced = 0
      commit((prev) => {
        const existing = new Set(
          prev.trades.filter((t) => t.importHash).map((t) => t.importHash as string),
        )
        let securities = [...prev.securities]
        const fresh: Trade[] = []
        const priceByTicker = new Map<string, number>()

        const ensureSec = (
          ticker: string,
          name: string,
          price: number,
          at?: string,
          meta?: { isin?: string; moexSecid?: string },
        ) => {
          const key = normalizeTicker(ticker)
          let sec = securities.find((s) => normalizeTicker(s.ticker) === key)
          if (!sec) {
            sec = {
              id: newId(),
              ticker: key,
              name,
              currency: 'RUB',
              lastPrice: price,
              priceUpdatedAt: at || new Date().toISOString(),
              isin: meta?.isin,
              moexSecid: meta?.moexSecid,
            }
            securities.push(sec)
          } else {
            securities = securities.map((s) =>
              s.id === sec!.id
                ? {
                    ...s,
                    name: s.name || name,
                    lastPrice: price > 0 ? price : s.lastPrice,
                    priceUpdatedAt: price > 0 ? at || s.priceUpdatedAt : s.priceUpdatedAt,
                    isin: meta?.isin || s.isin,
                    moexSecid: meta?.moexSecid || s.moexSecid,
                  }
                : s,
            )
            sec = securities.find((s) => s.id === sec!.id)!
          }
          return sec
        }

        for (const row of report.trades) {
          if (existing.has(row.importKey)) {
            skipped++
            continue
          }
          existing.add(row.importKey)
          priceByTicker.set(normalizeTicker(row.ticker), row.price)
          const sec = ensureSec(row.ticker, row.name, row.price, row.date)
          fresh.push({
            id: newId(),
            date: row.date,
            securityId: sec.id,
            side: row.side,
            quantity: row.quantity,
            price: row.price,
            fee: row.fee,
            accountId,
            note: `${row.name} · сделка ${row.dealSum}`,
            importHash: row.importKey,
          })
          added++
        }

        let allTrades = [...fresh, ...prev.trades]
        for (const pos of report.positions) {
          const ticker = normalizeTicker(pos.ticker)
          const tradePrice = priceByTicker.get(ticker)
          const existingSec = securities.find((s) => normalizeTicker(s.ticker) === ticker)
          const price = guessPrice(
            ticker,
            tradePrice || (existingSec && existingSec.lastPrice > 0 ? existingSec.lastPrice : 0),
          )
          const sec = ensureSec(pos.ticker, pos.name, price, undefined, {
            isin: pos.isin,
            moexSecid: pos.moexSecid,
          })
          const holdingsNow = computeHoldings(securities, allTrades)
          const cur = holdingsNow.find((h) => h.securityId === sec.id)?.quantity || 0
          if (Math.abs(pos.quantity - cur) < 1e-8) {
            positionsSynced++
            continue
          }
          const adjKey = `pos|${ticker}|${pos.quantity}`
          allTrades = allTrades.filter(
            (t) => !(t.importHash && t.importHash.startsWith(`pos|${ticker}|`)),
          )
          const still = computeHoldings(securities, allTrades)
          const cur2 = still.find((h) => h.securityId === sec.id)?.quantity || 0
          const delta2 = pos.quantity - cur2
          if (Math.abs(delta2) < 1e-8) {
            positionsSynced++
            continue
          }
          const side = delta2 > 0 ? 'buy' : 'sell'
          const qty = Math.abs(delta2)
          const px = price > 0 ? price : guessPrice(ticker)
          allTrades = [
            {
              id: newId(),
              date: new Date().toISOString(),
              securityId: sec.id,
              side,
              quantity: qty,
              price: px,
              fee: 0,
              accountId,
              note: 'Остаток по брокерскому отчёту',
              importHash: adjKey,
            },
            ...allTrades,
          ]
          positionsSynced++
        }

        if (report.cashRub != null && Number.isFinite(report.cashRub)) {
          const cashKey = `cash|RUB|${accountId}`
          allTrades = allTrades.filter((t) => t.importHash !== cashKey)
          allTrades = [
            {
              id: newId(),
              date: new Date().toISOString(),
              side: 'deposit',
              quantity: 1,
              price: report.cashRub,
              fee: 0,
              accountId,
              note: 'Денежные средства по брокерскому отчёту',
              importHash: cashKey,
            },
            ...allTrades,
          ]
        }

        return {
          ...prev,
          securities,
          trades: allTrades,
          accounts: prev.accounts.map((a) =>
            a.id === accountId ? { ...a, lastImportAt: new Date().toISOString() } : a,
          ),
        }
      })
      return { added, skipped, positions: positionsSynced }
    },
    refreshPrices: async () => {
      const secs = dataRef.current.securities
      if (!secs.length) return { updated: 0 }
      const prices = await fetchMoexPrices(
        secs.map((s) => {
          const t = s.ticker.toUpperCase()
          const isin = s.isin || (/^RU[0-9A-Z]{10}$/i.test(t) ? t : undefined)
          const moexSecid =
            s.moexSecid ||
            (/^SU\d{5}RMFS\d$/i.test(t) ? t : undefined) ||
            (/^RU[0-9A-Z]{10}$/i.test(t) ? t : undefined) ||
            (/^[A-Z0-9]{1,6}$/.test(t) ? t : undefined)
          return { ticker: s.ticker, isin, moexSecid }
        }),
      )
      let updated = 0
      commit((prev) => ({
        ...prev,
        securities: prev.securities.map((s) => {
          const px =
            prices.get(s.ticker.toUpperCase()) ||
            (s.isin ? prices.get(s.isin.toUpperCase()) : undefined) ||
            (s.moexSecid ? prices.get(s.moexSecid.toUpperCase()) : undefined) ||
            (/^RU[0-9A-Z]{10}$/i.test(s.ticker) ? prices.get(s.ticker.toUpperCase()) : undefined)
          if (!px || px <= 0) return s
          updated++
          return { ...s, lastPrice: px, priceUpdatedAt: new Date().toISOString() }
        }),
      }))
      return { updated }
    },
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp outside provider')
  return ctx
}
