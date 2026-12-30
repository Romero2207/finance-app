const GLYPHS: Record<string, string> = {
  Еда: 'M5 10h14l-1.5 9h-11L5 10zM9 10l3-5 3 5',
  'Кафе и доставка': 'M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 4v2M12 4v2',
  Транспорт: 'M6 17V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v10H6zM6 11h12M8 17v2M16 17v2M9 14h.01M15 14h.01',
  Жильё: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5',
  Связь: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  Подписки: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
  Здоровье: 'M12 20s-8-5-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15 12 20 12 20z',
  Развлечения: 'M12 4l2.4 5 5.6.8-4 3.9.9 5.5L12 16.6l-4.9 2.6.9-5.5-4-3.9 5.6-.8z',
  Покупки: 'M6 8h12l1 12H5L6 8zM9 8a3 3 0 0 1 6 0',
  'Переводы людям': 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0',
  transfer: 'M4 8h15l-4-4M20 16H5l4 4',
  income: 'M12 5v14M6 13l6 6 6-6',
  other: 'M6 12h.01M12 12h.01M18 12h.01',
}

export function TxIcon({ name, color, type }: { name?: string; color?: string; type?: string }) {
  const key =
    type === 'transfer' ? 'transfer' : type === 'income' ? 'income' : name && GLYPHS[name] ? name : 'other'
  const c = type === 'transfer' ? '#8f8a82' : color || (type === 'income' ? '#3f8f68' : '#a39d93')
  return (
    <span className="avatar" style={{ background: `${c}24`, color: `color-mix(in srgb, ${c} 75%, #222)` }} aria-hidden>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={key === 'other' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d={GLYPHS[key]} />
      </svg>
    </span>
  )
}
