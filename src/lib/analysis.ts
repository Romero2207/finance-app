import type { AppData, Transaction } from '../types'
import { isEssential, UNCATEGORIZED, UNCATEGORIZED_COLOR } from './categories'
import { BROKER_RE } from './classify'
import { formatMoney } from './money'
import { extractPattern } from './rules'

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
const MONTHS_IN = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре']

export function currentMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function todayIso(): string {
  const d = new Date()
  return `${currentMonth()}-${String(d.getDate()).padStart(2, '0')}`
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

export function monthShort(ym: string): string {
  return MONTHS[Number(ym.slice(5, 7)) - 1].slice(0, 3).toLowerCase()
}

export function monthIn(ym: string): string {
  return `в ${MONTHS_IN[Number(ym.slice(5, 7)) - 1]}`
}

export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100
  const b = a % 10
  if (a > 10 && a < 20) return many
  if (b === 1) return one
  if (b >= 2 && b <= 4) return few
  return many
}

export function latestMonth(txs: Transaction[]): string {
  let max = ''
  for (const t of txs) if (t.date.slice(0, 7) > max) max = t.date.slice(0, 7)
  return max || currentMonth()
}

export interface CategoryTotal {
  id: string
  name: string
  color: string
  value: number
  prev: number
  count: number
  essential: boolean
}

export interface AccountTotal {
  id: string
  name: string
  income: number
  expense: number
  count: number
}

export interface MonthSummary {
  month: string
  income: number
  expense: number
  left: number
  ownTransfers: number
  invested: number
  essential: number
  accounts: AccountTotal[]
  categories: CategoryTotal[]
  txs: Transaction[]
}

export function monthTotals(txs: Transaction[], month: string) {
  let income = 0
  let expense = 0
  for (const t of txs) {
    if (!t.date.startsWith(month)) continue
    if (t.type === 'income') income += t.amount
    else if (t.type === 'expense') expense += t.amount
  }
  return { income, expense }
}

export function summarize(data: AppData, month: string): MonthSummary {
  const prevMonth = shiftMonth(month, -1)
  const cats = new Map(data.categories.map((c) => [c.id, c]))
  const brokers = new Set(data.accounts.filter((a) => a.kind === 'broker').map((a) => a.id))
  const txs = data.transactions.filter((t) => t.date.startsWith(month))

  const byCat = new Map<string, CategoryTotal>()
  const catRow = (id?: string) => {
    const c = id ? cats.get(id) : undefined
    const key = c?.id || 'none'
    let row = byCat.get(key)
    if (!row) {
      row = {
        id: key,
        name: c?.name || UNCATEGORIZED,
        color: c?.color || UNCATEGORIZED_COLOR,
        value: 0,
        prev: 0,
        count: 0,
        essential: isEssential(c),
      }
      byCat.set(key, row)
    }
    return row
  }

  const byAcc = new Map<string, AccountTotal>()
  for (const a of data.accounts) {
    if (a.kind === 'broker') continue
    byAcc.set(a.id, { id: a.id, name: a.name, income: 0, expense: 0, count: 0 })
  }

  let income = 0
  let expense = 0
  let ownTransfers = 0
  let invested = 0
  let essential = 0

  for (const t of txs) {
    let acc = byAcc.get(t.accountId)
    if (!acc && t.type !== 'transfer') {
      const a = data.accounts.find((x) => x.id === t.accountId)
      acc = { id: t.accountId, name: a?.name || 'Счёт', income: 0, expense: 0, count: 0 }
      byAcc.set(t.accountId, acc)
    }
    if (acc) acc.count++
    if (t.type === 'income') {
      income += t.amount
      if (acc) acc.income += t.amount
    } else if (t.type === 'expense') {
      expense += t.amount
      if (acc) acc.expense += t.amount
      const row = catRow(t.categoryId)
      row.value += t.amount
      row.count++
      if (row.essential) essential += t.amount
    } else {
      const outgoing = t.transferKind !== 'in'
      const toBroker =
        (t.toAccountId && brokers.has(t.toAccountId)) ||
        (!brokers.has(t.accountId) && BROKER_RE.test(t.payee))
      if (toBroker) invested += outgoing ? t.amount : -t.amount
      else if (brokers.has(t.accountId)) invested += outgoing ? -t.amount : t.amount
      else if (outgoing) ownTransfers += t.amount
    }
  }

  for (const t of data.transactions) {
    if (t.type === 'expense' && t.date.startsWith(prevMonth)) catRow(t.categoryId).prev += t.amount
  }

  const categories = [...byCat.values()]
    .filter((c) => c.value > 0)
    .sort((a, b) => (a.id === 'none' ? 1 : b.id === 'none' ? -1 : b.value - a.value))

  return {
    month,
    income,
    expense,
    left: income - expense,
    ownTransfers,
    invested,
    essential,
    accounts: [...byAcc.values()],
    categories,
    txs,
  }
}

export interface Insight {
  tone: 'good' | 'warn' | 'neutral'
  text: string
  detail?: string
  to?: string
}

const pct = (a: number, b: number) => Math.round((a / b) * 100)

export function buildInsights(data: AppData, s: MonthSummary): Insight[] {
  const out: Insight[] = []
  if (!s.income && !s.expense) return out
  const prevMonth = shiftMonth(s.month, -1)
  const prev = monthTotals(data.transactions, prevMonth)
  const known = s.categories.filter((c) => c.id !== 'none')
  const unknown = s.categories.find((c) => c.id === 'none')
  const mostlyKnown = s.expense > 0 && (unknown?.value || 0) / s.expense < 0.5

  if (s.income > 0 && s.expense > 0) {
    if (s.left >= 0) {
      const share = pct(s.left, s.income)
      out.push({
        tone: share >= 10 ? 'good' : 'neutral',
        text: `Удалось сохранить ${share}% дохода.`,
        detail:
          s.invested > 0
            ? `Из этого в инвестиции отправлено ${formatMoney(s.invested)}.`
            : share >= 20
              ? 'Это хороший запас на накопления.'
              : undefined,
      })
    } else {
      out.push({
        tone: 'warn',
        text: `Потрачено на ${formatMoney(-s.left)} больше, чем пришло.`,
        detail: 'Если доход пришёл на другой банк, добавьте и его.',
      })
    }
  } else if (s.expense > 0) {
    out.push({
      tone: 'neutral',
      text: 'Доходов за этот месяц пока нет.',
      detail: 'Добавьте их, чтобы увидеть, сколько осталось.',
      to: '/totals',
    })
  }

  if (prev.expense > 0 && s.expense > 0) {
    const diff = s.expense - prev.expense
    const change = pct(Math.abs(diff), prev.expense)
    const partial = s.month === currentMonth() && new Date().getDate() < 25
    if (change >= 5 && !(partial && diff < 0)) {
      out.push({
        tone: diff > 0 ? 'warn' : 'good',
        text: `Расходы ${diff > 0 ? 'выросли' : 'снизились'} на ${change}%: это на ${formatMoney(Math.abs(diff))} ${diff > 0 ? 'больше' : 'меньше'}, чем ${monthIn(prevMonth)}.`,
      })
    }

    const moves = known
      .filter((c) => c.prev > 0)
      .map((c) => ({ c, d: c.value - c.prev }))
      .filter(({ c, d }) => Math.abs(d) >= Math.max(1000, s.expense * 0.03) && Math.abs(d) / c.prev >= 0.15)
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    const up = moves.find((m) => m.d > 0)
    const down = partial ? undefined : moves.find((m) => m.d < 0)
    if (up) {
      out.push({
        tone: 'warn',
        text: `«${up.c.name}»: траты выросли на ${formatMoney(up.d)} (+${pct(up.d, up.c.prev)}%).`,
        detail: `Было ${formatMoney(up.c.prev)}, стало ${formatMoney(up.c.value)}.`,
        to: `/transactions?cat=${up.c.id}`,
      })
    }
    if (down) {
      out.push({
        tone: 'good',
        text: `«${down.c.name}»: удалось сэкономить ${formatMoney(-down.d)}.`,
        detail: `Было ${formatMoney(down.c.prev)}, стало ${formatMoney(down.c.value)}.`,
        to: `/transactions?cat=${down.c.id}`,
      })
    }
  }

  if (mostlyKnown && s.essential > 0) {
    const names = known.filter((c) => c.essential).map((c) => c.name.toLowerCase()).join(', ')
    const free = s.income - s.essential
    out.push({
      tone: 'neutral',
      text:
        s.income > 0 && free > 0
          ? `После обязательных трат остаётся ${formatMoney(free)}.`
          : `На обязательные траты ушло ${formatMoney(s.essential)}.`,
      detail:
        s.income > 0 && free > 0
          ? `На обязательное (${names}) ушло ${formatMoney(s.essential)}.`
          : `Сюда входит: ${names}.`,
    })
  }

  if (known[0] && mostlyKnown) {
    out.push({
      tone: 'neutral',
      text: `Больше всего ушло на статью «${known[0].name}»: ${formatMoney(known[0].value)}, это ${pct(known[0].value, s.expense)}% всех расходов.`,
      to: `/transactions?cat=${known[0].id}`,
    })
  }

  const subs = known.find((c) => c.name === 'Подписки')
  if (subs) {
    const names = [
      ...new Set(s.txs.filter((t) => t.categoryId === subs.id && !t.monthlyTotal).map((t) => t.payee)),
    ]
    out.push({
      tone: 'neutral',
      text: `Подписки обходятся в ${formatMoney(subs.value)} в месяц, за год это ${formatMoney(subs.value * 12)}.`,
      detail: names.length ? names.slice(0, 4).join(', ') + (names.length > 4 ? '…' : '') : undefined,
      to: `/transactions?cat=${subs.id}`,
    })
  }

  const single = s.txs.filter((t) => t.type === 'expense' && !t.monthlyTotal)
  const biggest = single.reduce<Transaction | undefined>((m, t) => (!m || t.amount > m.amount ? t : m), undefined)
  if (biggest && single.length >= 5) {
    out.push({
      tone: 'neutral',
      text: `Самая крупная трата: ${biggest.payee}, ${formatMoney(biggest.amount)}.`,
    })
  }

  const freq = new Map<string, { name: string; n: number; sum: number }>()
  for (const t of single) {
    const k = extractPattern(t.payee)
    if (!k || /перевод/.test(k)) continue
    const f = freq.get(k) || { name: t.payee, n: 0, sum: 0 }
    f.n++
    f.sum += t.amount
    freq.set(k, f)
  }
  const top = [...freq.values()].sort((a, b) => b.n - a.n)[0]
  if (top && top.n >= 5) {
    out.push({
      tone: 'neutral',
      text: `Чаще всего вы платили здесь: ${top.name}.`,
      detail: `${top.n} ${plural(top.n, 'раз', 'раза', 'раз')} на общую сумму ${formatMoney(top.sum)}.`,
    })
  }

  if (unknown && unknown.value / s.expense >= 0.1) {
    const manual = single.every((t) => t.categoryId)
    out.push({
      tone: 'neutral',
      text: `${formatMoney(unknown.value)} пока не разнесено по статьям.`,
      detail: manual
        ? 'Можно разбить итог по статьям, чтобы увидеть больше.'
        : 'Выберите статью один раз, и похожие покупки разнесутся сами.',
      to: manual ? '/totals' : '/transactions?cat=none',
    })
  }

  return out
}
