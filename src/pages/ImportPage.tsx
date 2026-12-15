import { useRef, useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { parseBankCsv, type ParsedCsvRow } from '../lib/csv'
import { formatMoney } from '../lib/money'
import { extractPdfText } from '../lib/pdfText'
import { parseTinkoffStatementText } from '../lib/tinkoffPdf'

export function ImportPage() {
  const { data, importRows, addTransaction, importDue } = useApp()
  const [accountId, setAccountId] = useState(data.accounts[0]?.id || '')
  const [tab, setTab] = useState<'file' | 'shot'>('file')
  const [status, setStatus] = useState('')
  const [preview, setPreview] = useState<ParsedCsvRow[]>([])
  const rowsRef = useRef<ParsedCsvRow[]>([])
  const sourceRef = useRef<'csv' | 'pdf'>('csv')
  const [shotAmount, setShotAmount] = useState('')
  const [shotPayee, setShotPayee] = useState('')

  async function onFile(file: File) {
    setStatus('Читаю…')
    try {
      const name = file.name.toLowerCase()
      let rows: ParsedCsvRow[] = []

      if (name.endsWith('.pdf') || file.type === 'application/pdf') {
        const text = await extractPdfText(file)
        rows = parseTinkoffStatementText(text)
        sourceRef.current = 'pdf'
        if (!rows.length) {
          throw new Error('В PDF не нашёл операции. Нужна выписка Т‑Банка или CSV.')
        }
      } else {
        rows = parseBankCsv(await file.text())
        sourceRef.current = 'csv'
      }

      rowsRef.current = rows
      setPreview(rows.slice(0, 12))
      setStatus(`${rows.length} операций`)
    } catch (err) {
      rowsRef.current = []
      setPreview([])
      setStatus(err instanceof Error ? err.message : 'Ошибка файла')
    }
  }

  function commitImport() {
    const rows = rowsRef.current
    if (!rows.length || !accountId) return
    const res = importRows(accountId, rows, sourceRef.current)
    setStatus(`+${res.added} · дублей ${res.skipped}`)
    setPreview([])
    rowsRef.current = []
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
          Выписка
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
            <p className="hint">
              Т‑Банк: «Выписка по счёту» (PDF) или история → CSV. Яндекс — CSV.
            </p>
            {status && <p className="hint">{status}</p>}
          </div>

          {preview.length > 0 && (
            <>
              <section className="section">
                <div className="section-head">
                  <h2>Превью</h2>
                </div>
                <div className="group">
                  {preview.map((r, i) => (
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
