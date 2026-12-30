import { useApp } from '../context/AppContext'
import { currentMonth, latestMonth, monthLabel, shiftMonth } from '../lib/analysis'

export function MonthSwitcher() {
  const { data, month, setMonth } = useApp()
  const latest = latestMonth(data.transactions)
  const max = latest > currentMonth() ? latest : currentMonth()
  return (
    <div className="month-switch">
      <button type="button" className="icon-btn" aria-label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(month, -1))}>
        <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg>
      </button>
      <h1>{monthLabel(month)}</h1>
      <button type="button" className="icon-btn" aria-label="Следующий месяц" disabled={month >= max} onClick={() => setMonth(shiftMonth(month, 1))}>
        <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
      </button>
    </div>
  )
}
