import { useRef, useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { isBrokerReportText, parseBrokerReportText, type ParsedBrokerTrade } from '../lib/brokerPdf'
import { parseBankCsv, type ParsedCsvRow } from '../lib/csv'
import { formatMoney } from '../lib/money'
import { extractPdfText } from '../lib/pdfText'
import { parseTinkoffStatementText } from '../lib/tinkoffPdf'

export function ImportPage() {
  const { data, importRows, importBrokerTrades, addTransaction, importDue } = useApp()
  const brokerAccount =
    data.accounts.find((a) => a.kind === 'broker')?.id || data.accounts[0]?.id || ''
  const [accountId, setAccountId] = useState(data.accounts[0]?.id || '')
  const [tab, setTab] = useState<'file' | 'shot'>('file')
  const [status, setStatus] = useState('')
  const [mode, setMode] = useState<'bank' | 'broker' | null>(null)
  const [bankPreview, setBankPreview] = useState<ParsedCsvRow[]>([])
  const [brokerPreview, setBrokerPreview] = useState<ParsedBrokerTrade[]>([])
  const bankRef = useRef<ParsedCsvRow[]>([])
  const brokerRef = useRef<ParsedBrokerTrade[]>([])
  const sourceRef = useRef<'csv' | 'pdf'>('csv')
  const [shotAmount, setShotAmount] = useState('')
  const [shotPayee, setShotPayee] = useState('')

  async function onFile(file: File) {
    setStatus('Читаю…')
    setBankPreview([])
    setBrokerPreview([])
    bankRef.current = []
    brokerRef.current = []
    setMode(null)
    try {
      const name = file.name.toLowerCase()
      const isPdf = name.endsWith('.pdf') || file.type === 'application/pdf'

      if (isPdf) {
        const text = await extractPdfText(file)
        if (isBrokerReportText(text) || /brokerskiy|брокерск/i.test(name)) {
          const trades = parseBrokerReportText(text)
          if (!trades.length) throw new Error('В брокерском отчёте не нашёл сделки')
          brokerRef.current = trades
          setBrokerPreview(trades.slice(0, 15))
          setMode('broker')
          setAccountId(brokerAccount)
          setStatus(`Брокер: ${trades.length} сделок`)
          return
        }
        const rows = parseTinkoffStatementText(text)
        sourceRef.current = 'pdf'
        if (!rows.length) {
          throw new Error('Не нашёл операции. Нужна выписка карты или брокерский отчёт Т‑Банка.')
        }
        bankRef.current = rows
        setBankPreview(rows.slice(0, 12))
        setMode('bank')
        setStatus(`Карта: ${rows.length} операций`)
        return
      }

      const rows = parseBankCsv(await file.text())
      sourceRef.current = 'csv'
      bankRef.current = rows
      setBankPreview(rows.slice(0, 12))
      setMode('bank')
      setStatus(`CSV: ${rows.length} операций`)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Ошибка файла')
    }
  }

  function commitImport() {
    if (mode === 'broker') {
      const trades = brokerRef.current
      if (!trades.length || !accountId) return
      const res = importBrokerTrades(accountId, trades)
      setStatus(`Сделки: +${res.added} · дублей ${res.skipped}. Смотрите «Инвест».`)
      setBrokerPreview([])
      brokerRef.current = []
      setMode(null)
      return
    }
    const rows = bankRef.current
    if (!rows.length || !accountId) return
    const res = importRows(accountId, rows, sourceRef.current)
    setStatus(`+${res.added} · дублей ${res.skipped}`)
    setBankPreview([])
    bankRef.current = []
    setMode(null)
  }

  function onScreenshot(e: FormEvent) {
    e.preventDefault()
    const value = Number(shotAmount.replace(',', '.'))
    if (!value || !accountId) return
    addTransaction({
      date: new Date().toISOString(),
      amount: Math.abs(value),
      type: 'expense',
      accountId,
      payee: shotPayee || 'Скрин',
      source: 'screenshot',
    })
    setShotAmount('')
    setShotPayee('')
    setStatus('Сохранено')
  }

  return (
    <>
      <header className="page-head">
        <h1>Импорт</h1>
      </header>

      {importDue.length > 0 && (
        <div className="banner">
          <span>{importDue.map((a) => a.name).join(', ')}</span>
          <span className="pill-tag">пора</span>
        </div>
      )}

      <div className="seg orange">
        <button
          type="button"
          className={tab === 'file' ? 'active' : ''}
          onClick={() => setTab('file')}
        >
          Файл
        </button>
        <button
          type="button"
          className={tab === 'shot' ? 'active' : ''}
          onClick={() => setTab('shot')}
        >
          Скрин
        </button>
      </div>

      {tab === 'file' ? (
        <>
          <div className="sheet">
            <p className="hint" style={{ marginTop: 0 }}>
              Карта: выписка PDF/CSV. Брокер: «Брокерский отчёт» PDF из Т‑Инвестиций.
            </p>
            <div className="field">
              <label>Счёт</label>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.kind === 'broker' ? ' (брокер)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>PDF или CSV</label>
              <input
                type="file"
                accept=".pdf,.csv,application/pdf,text/csv"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void onFile(f)
                }}
              />
            </div>
            {status && <p className="hint">{status}</p>}
          </div>

          {bankPreview.length > 0 && (
            <>
              <section className="section">
                <div className="section-head">
                  <h2>Превью карты</h2>
                </div>
                <div className="group">
                  {bankPreview.map((r, i) => (
                    <div className="row" key={`${r.date}-${i}`}>
                      <div className="row-body">
                        <div className="row-title">{r.payee}</div>
                        <div className="row-sub">
                          {new Date(r.date).toLocaleDateString('ru-RU')}
                        </div>
                      </div>
                      <div className={`row-amount money ${r.amount < 0 ? '' : 'pos'}`}>
                        {formatMoney(r.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
              <div className="btn-stack">
                <button type="button" className="btn" onClick={commitImport}>
                  Загрузить
                </button>
              </div>
            </>
          )}

          {brokerPreview.length > 0 && (
            <>
              <section className="section">
                <div className="section-head">
                  <h2>Превью сделок</h2>
                </div>
                <div className="group">
                  {brokerPreview.map((t, i) => (
                    <div className="row" key={`${t.importKey}-${i}`}>
                      <div className="row-body">
                        <div className="row-title">
                          {t.side === 'buy' ? 'Покупка' : 'Продажа'} {t.ticker}
                        </div>
                        <div className="row-sub">
                          {new Date(t.date).toLocaleDateString('ru-RU')} · {t.quantity} шт ·{' '}
                          {t.name}
                        </div>
                      </div>
                      <div className="row-amount money">{formatMoney(t.dealSum)}</div>
                    </div>
                  ))}
                </div>
              </section>
              <div className="btn-stack">
                <button type="button" className="btn" onClick={commitImport}>
                  В портфель
                </button>
              </div>
            </>
          )}
        </>
      ) : (
        <form onSubmit={onScreenshot}>
          <div className="sheet">
            <div className="field">
              <label>Фото</label>
              <input type="file" accept="image/*" capture="environment" />
            </div>
            <div className="field">
              <label>Сумма</label>
              <input
                className="amount-input"
                inputMode="decimal"
                value={shotAmount}
                onChange={(e) => setShotAmount(e.target.value)}
                placeholder="0"
                required
              />
            </div>
            <div className="field">
              <label>Счёт</label>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Место</label>
              <input
                value={shotPayee}
                onChange={(e) => setShotPayee(e.target.value)}
                placeholder="Магнит"
              />
            </div>
            {status && <p className="hint">{status}</p>}
          </div>
          <div className="btn-stack">
            <button className="btn" type="submit">
              Сохранить
            </button>
          </div>
        </form>
      )}
    </>
  )
}
