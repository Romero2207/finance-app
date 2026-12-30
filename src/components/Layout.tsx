import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useApp } from '../context/AppContext'

const links = [
  { to: '/', label: 'Обзор', end: true, d: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5' },
  { to: '/transactions', label: 'Операции', d: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01' },
  { to: '/import', label: 'Добавить', d: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v8M8 12h8' },
  { to: '/portfolio', label: 'Инвестиции', d: 'M4 19h16M5 15l5-5 4 3 6-7' },
  { to: '/settings', label: 'Настройки', d: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4' },
]

export function Layout() {
  const { pathname } = useLocation()
  const { demo, stopDemo, storageError, data } = useApp()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="app-shell">
      <nav className="nav" aria-label="Навигация">
        <div className="brand">
          Сводка
          {data.profile?.name && <small>{data.profile.name}</small>}
        </div>
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) =>
              `nav-link${isActive || (l.to === '/import' && pathname === '/totals') ? ' active' : ''}`
            }
          >
            <svg viewBox="0 0 24 24" aria-hidden><path d={l.d} /></svg>
            <span>{l.label}</span>
          </NavLink>
        ))}
        <p className="nav-foot">Данные хранятся только на этом устройстве</p>
      </nav>
      <main className={`content${pathname === '/' ? ' wide' : ''}`}>
        {storageError && (
          <p className="status" role="alert">Не удалось сохранить изменения на устройстве. Сохраните копию в настройках.</p>
        )}
        {demo && (
          <div className="demo-note">
            <span>Это пример. Цифры выдуманы и не сохраняются.</span>
            <button type="button" className="link-quiet" onClick={stopDemo}>
              Выйти из примера
            </button>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  )
}
