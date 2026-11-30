import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  CalendarCheck,
  Compass,
  LogOut,
  MessageSquare,
  Plus,
  Trophy,
  User,
  UsersRound,
} from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from './Avatar'
import { CompletionPrompt } from './CompletionPrompt'
import { CrewderPrompt } from './CrewderPrompt'
import { Logo } from './Logo'
import { Toast } from './Toast'
import { ThemeSwitch } from './ThemeSwitch'
import { useApp } from '../lib/store'

const tabs = [
  { to: '/', label: 'Discover', icon: Compass, end: true },
  { to: '/plans', label: 'Your plans', icon: CalendarCheck, end: false },
  { to: '/messages', label: 'Messages', icon: MessageSquare, end: false },
  { to: '/crewder', label: 'CREWDER', icon: UsersRound, end: false },
  { to: '/rankings', label: 'Rankings', icon: Trophy, end: false },
  { to: '/profile', label: 'Profile', icon: User, end: false },
]

export function AppShell() {
  const { me, logout, unreadTotal, crewderUnreadTotal } = useApp()
  const navigate = useNavigate()

  async function handleSignOut() {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="app-bg min-h-dvh text-ink">
      <header className="sticky top-0 z-40 border-b border-line bg-card/90 backdrop-blur-xl">
        <div className="flex h-16 w-full items-center gap-1.5 px-3 sm:px-5">
          <Link to="/" className="press mr-0.5 shrink-0" aria-label="Friender home">
            <Logo />
          </Link>

          <nav className="mx-auto flex min-w-0 items-center gap-0.5 sm:gap-1">
            {tabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  clsx(
                    'press flex items-center gap-1.5 rounded-xl px-2 py-2 text-[11.5px] font-semibold lg:px-2.5 lg:text-[12px]',
                    isActive
                      ? 'bg-brand text-white'
                      : 'text-muted hover:bg-input hover:text-ink',
                  )
                }
              >
                <span className="relative">
                  <tab.icon className="h-4 w-4" />
                  {tab.to === '/messages' && unreadTotal > 0 ? (
                    <span className="absolute -right-1.5 -top-1.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-danger px-0.5 text-[8px] font-bold leading-none text-white">
                      {unreadTotal > 9 ? '9+' : unreadTotal}
                    </span>
                  ) : null}
                  {tab.to === '/crewder' && crewderUnreadTotal > 0 ? (
                    <span className="absolute -right-1.5 -top-1.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-danger px-0.5 text-[8px] font-bold leading-none text-white">
                      {crewderUnreadTotal > 9 ? '9+' : crewderUnreadTotal}
                    </span>
                  ) : null}
                </span>
                <span className="hidden lg:inline">{tab.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeSwitch />
            <Link
              to="/create"
              className="press inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand px-3 text-[12.5px] font-bold text-white shadow-[0_10px_26px_-14px_rgba(74,122,158,0.9)] hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New plan</span>
            </Link>
            {me ? (
              <Link
                to="/profile"
                aria-label="Your profile"
                title={`@${me.handle}`}
                className="press flex items-center gap-2"
              >
                <Avatar user={me} size="sm" className="ring-2 ring-line" />
                <span className="hidden max-w-[120px] truncate text-[11.5px] font-semibold text-ink md:block">
                  {me.displayName}
                </span>
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              title="Sign out"
              className="press hidden h-10 w-10 place-items-center rounded-xl border border-line bg-card text-muted hover:border-disabled hover:bg-input hover:text-ink sm:grid"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-20 pt-6 md:px-8 md:pt-10">
        <Outlet />
      </main>

      <Toast />
      <CompletionPrompt />
      <CrewderPrompt />
    </div>
  )
}
