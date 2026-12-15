import { NavLink, Outlet } from 'react-router-dom'

const links = [
  {
    to: '/',
    label: 'Главная',
    end: true,
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5z" />
      </svg>
    ),
  },
  {
    to: '/transactions',
    label: 'История',
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M8 7h11M8 12h11M8 17h11" />
        <path d="M4 7h.01M4 12h.01M4 17h.01" />
      </svg>
    ),
  },
  {
    to: '/import',
    label: 'Импорт',
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M12 4v10" />
        <path d="m8 10 4 4 4-4" />
        <path d="M5 19h14" />
      </svg>
    ),
  },
  {
    to: '/portfolio',
    label: 'Инвест',
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M4 19V5" />
        <path d="M4 19h16" />
        <path d="m7 14 4-4 3 3 5-6" />
      </svg>
    ),
  },
  {
    to: '/settings',
    label: 'Ещё',
    icon: (
      <svg viewBox="0 0 24 24">
        <circle cx="12" cy="6" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="12" cy="18" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
]

export function Layout() {
  return (
    <div className="app-shell">
      <Outlet />
      <nav className="bottom-nav" aria-label="Навигация">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            {l.icon}
            {l.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
