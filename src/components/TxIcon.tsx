type Props = {
  payee: string
  categoryName?: string
  type?: string
  className?: string
}

type Kind =
  | 'food'
  | 'shop'
  | 'pharmacy'
  | 'cafe'
  | 'transfer'
  | 'cashback'
  | 'income'
  | 'broker'
  | 'transport'
  | 'health'
  | 'other'

function detectKind(payee: string, categoryName?: string, type?: string): Kind {
  const t = `${payee} ${categoryName || ''}`.toLowerCase()

  if (type === 'transfer' || /перевод|брокер/.test(t)) return /брокер|инвест/.test(t) ? 'broker' : 'transfer'
  if (/кэшб|cashback/.test(t)) return 'cashback'
  if (type === 'income' || /зарплат|пополнение\.?\s*система|сбп/.test(t)) return 'income'
  if (/пятер|пятёр|magnit|магнит|maxi|лента|светофор|перекр|ашан|дикси/.test(t)) return 'food'
  if (/додо|пицц|тандыр|вкусно|кофе|starbucks|бургер|kfc|шоколадн/.test(t)) return 'cafe'
  if (/аптек|apteka|ригла|здрав|стомат|клиник/.test(t)) return 'pharmacy'
  if (/яндекс.?го|taxi|такси|метро|автобус|азс|заправ|бензин/.test(t)) return 'transport'
  if (/здоров|медицин/.test(t) || categoryName === 'Здоровье') return 'health'
  if (/авито|ozon|wildberr|м\.?видео|dns|спортмастер|прокат/.test(t)) return 'shop'
  if (categoryName === 'Еда') return 'food'
  if (categoryName === 'Транспорт') return 'transport'
  return 'other'
}

const colors: Record<Kind, string> = {
  food: '#2ecc71',
  shop: '#ffb400',
  pharmacy: '#5dade2',
  cafe: '#e67e22',
  transfer: '#9b9b9b',
  cashback: '#f1c40f',
  income: '#27ae60',
  broker: '#8e44ad',
  transport: '#3498db',
  health: '#1abc9c',
  other: '#7f8c8d',
}

function Glyph({ kind }: { kind: Kind }) {
  const s = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  switch (kind) {
    case 'food':
      return (
        <svg {...s}>
          <path d="M12 3v18" />
          <path d="M7 7c0 3 2 5 5 5s5-2 5-5" />
          <path d="M8 21h8" />
        </svg>
      )
    case 'cafe':
      return (
        <svg {...s}>
          <path d="M5 9h12v4a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9z" />
          <path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" />
          <path d="M8 19h8" />
        </svg>
      )
    case 'pharmacy':
      return (
        <svg {...s}>
          <path d="M12 6v12" />
          <path d="M6 12h12" />
          <rect x="4" y="4" width="16" height="16" rx="3" />
        </svg>
      )
    case 'transfer':
      return (
        <svg {...s}>
          <path d="M7 7h11" />
          <path d="m14 3 4 4-4 4" />
          <path d="M17 17H6" />
          <path d="m10 13-4 4 4 4" />
        </svg>
      )
    case 'cashback':
      return (
        <svg {...s}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v8" />
          <path d="M9.5 10.5c.5-1 1.5-1.5 2.5-1.5s2 .6 2 1.5-1 1.5-2.5 1.5h0c-1.5 0-2.5.6-2.5 1.5s1 1.5 2.5 1.5 2-.5 2.5-1.5" />
        </svg>
      )
    case 'income':
      return (
        <svg {...s}>
          <path d="M12 19V5" />
          <path d="m7 10 5-5 5 5" />
        </svg>
      )
    case 'broker':
      return (
        <svg {...s}>
          <path d="M4 19V5" />
          <path d="M4 19h16" />
          <path d="m7 14 3-3 3 2 5-6" />
        </svg>
      )
    case 'transport':
      return (
        <svg {...s}>
          <rect x="4" y="7" width="16" height="9" rx="2" />
          <path d="M7 16v2" />
          <path d="M17 16v2" />
          <path d="M4 12h16" />
        </svg>
      )
    case 'health':
      return (
        <svg {...s}>
          <path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.5-7 10-7 10z" />
        </svg>
      )
    case 'shop':
      return (
        <svg {...s}>
          <path d="M6 8h12l-1 12H7L6 8z" />
          <path d="M9 8a3 3 0 0 1 6 0" />
        </svg>
      )
    default:
      return (
        <svg {...s}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4" />
          <path d="M12 16h.01" />
        </svg>
      )
  }
}

export function TxIcon({ payee, categoryName, type, className }: Props) {
  const kind = detectKind(payee, categoryName, type)
  return (
    <div
      className={`avatar icon-avatar ${className || ''}`}
      style={{ background: `${colors[kind]}22`, color: colors[kind] }}
      aria-hidden
    >
      <Glyph kind={kind} />
    </div>
  )
}
