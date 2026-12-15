import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { exportBackup, loadData, parseBackup, saveData } from '../data/store'
import { classifyOperation } from '../lib/classify'
import { importHash } from '../lib/hash'
import { newId } from '../lib/id'
import { computeHoldings, portfolioTotals } from '../lib/portfolio'
import { learnRule, matchCategory } from '../lib/rules'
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
  addAccount: (account: Omit<Account, 'id'> & { id?: string }) => void
  updateAccount: (id: string, patch: Partial<Account>) => void
  importRows: (
    accountId: string,
    rows: { date: string; amount: number; payee: string; note?: string }[],
    source?: 'csv' | 'pdf',
  ) => { added: number; skipped: number }
  addSecurity: (s: Omit<Security, 'id'> & { id?: string }) => void
  updateSecurity: (id: string, patch: Partial<Security>) => void
  addTrade: (t: Omit<Trade, 'id'> & { id?: string }) => void
  setCategory: (txId: string, categoryId: string) => void
  addCategory: (c: Omit<Category, 'id'> & { id?: string }) => void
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

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadData())

  useEffect(() => {
    saveData(data)
  }, [data])

  const commit = useCallback((updater: (prev: AppData) => AppData) => {
    setData((prev) => recalcBalances(updater(prev)))
  }, [])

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
    addTransaction: (tx) => {
      commit((prev) => {
        let rules = prev.rules
        let categoryId = tx.categoryId
        if (!categoryId && tx.payee) {
          categoryId = matchCategory(tx.payee, rules)
        }
        if (categoryId && tx.payee) {
          rules = learnRule(rules, tx.payee, categoryId)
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
      commit((prev) => ({
        ...prev,
        accounts: [
          ...prev.accounts,
          { ...account, id: account.id || newId() },
        ],
      }))
    },
    updateAccount: (id, patch) => {
      commit((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }))
    },
    importRows: (accountId, rows, source = 'csv') => {
      let added = 0
      let skipped = 0
      commit((prev) => {
        const existing = new Set(
          prev.transactions.filter((t) => t.importHash).map((t) => t.importHash),
        )
        let rules = prev.rules
        const fresh: Transaction[] = []
        const brokerId = prev.accounts.find((a) => a.kind === 'broker')?.id
        for (const row of rows) {
          const amount = Math.abs(row.amount)
          const classified = classifyOperation(row.payee, row.amount)
          const hash = importHash({
            date: row.date,
            amount: row.amount < 0 ? -amount : amount,
            payee: row.payee,
            accountId,
          })
          if (existing.has(hash)) {
            skipped++
            continue
          }
          existing.add(hash)
          let categoryId: string | undefined
          if (classified.type !== 'transfer') {
            categoryId = matchCategory(row.payee, rules)
            if (categoryId) rules = learnRule(rules, row.payee, categoryId)
          }
          const toAccountId =
            classified.type === 'transfer' &&
            /брокер/i.test(row.payee) &&
            classified.transferKind === 'out' &&
            brokerId &&
            brokerId !== accountId
              ? brokerId
              : undefined
          fresh.push({
            id: newId(),
            date: row.date,
            amount,
            type: classified.type,
            transferKind: classified.transferKind,
            accountId,
            toAccountId,
            payee: row.payee,
            note: row.note,
            categoryId,
            importHash: hash,
            source,
          })
          added++
        }
        return {
          ...prev,
          rules,
          transactions: [...fresh, ...prev.transactions],
          accounts: prev.accounts.map((a) =>
            a.id === accountId ? { ...a, lastImportAt: new Date().toISOString() } : a,
          ),
        }
      })
      return { added, skipped }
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
      commit((prev) => {
        const tx = prev.transactions.find((t) => t.id === txId)
        let rules = prev.rules
        if (tx?.payee) rules = learnRule(rules, tx.payee, categoryId)
        return {
          ...prev,
          rules,
          transactions: prev.transactions.map((t) =>
            t.id === txId ? { ...t, categoryId } : t,
          ),
        }
      })
    },
    addCategory: (c) => {
      commit((prev) => ({
        ...prev,
        categories: [...prev.categories, { ...c, id: c.id || newId() }],
      }))
    },
    downloadBackup: () => {
      const blob = new Blob([exportBackup(data)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `svodka-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    },
    restoreBackup: (raw) => {
      const parsed = parseBackup(raw)
      setData(recalcBalances(parsed))
    },
    resetDemo: () => {
      localStorage.removeItem('svodka-data-v1')
      setData(loadData())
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
      const secs = data.securities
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
