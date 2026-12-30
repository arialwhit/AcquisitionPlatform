import { useEffect, useState } from 'react'
import {
  createBrowserRouter,
  Link,
  NavLink,
  Outlet,
  RouterProvider,
  useLocation,
  useNavigate,
} from 'react-router'
import {
  Activity,
  ArrowDownUp,
  Bell,
  BookOpen,
  Bot,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Command,
  GitBranch,
  Inbox,
  LayoutDashboard,
  Loader2,
  Megaphone,
  Menu,
  Moon,
  PanelLeftClose,
  Plug,
  Search,
  Settings,
  Sparkles,
  Sun,
  UserRoundCheck,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { AuthProvider, useAuth } from './lib/auth'
import { StoreProvider, useStore } from './lib/store'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AuthScreen, EmailVerifyBanner } from './components/AuthGate'
import { btn, buttonIcon, Empty, field, Mark, Modal, pill, stroke } from './components/ui'
import { OverviewPage } from './pages/OverviewPage'
import { CrmPage } from './pages/CrmPage'
import { DataPage } from './pages/DataPage'
import { InboxPage } from './pages/InboxPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { CommandPage } from './pages/CommandPage'
import { DiscoveryPage } from './pages/DiscoveryPage'
import { CampaignsPage } from './pages/CampaignsPage'
import {
  ActivityPage,
  AgentsPage,
  IntegrationsPage,
  KnowledgePage,
  SettingsPage,
  UsagePage,
  WorkflowsPage,
} from './pages/OperationsPages'

const groups: [string, [string, string, LucideIcon][]][] = [
  [
    'Workspace',
    [
      ['Overview', '/', LayoutDashboard],
      ['AI Command Centre', '/command', Sparkles],
    ],
  ],
  [
    'Acquisition',
    [
      ['Lead Discovery', '/discovery', Search],
      ['All Prospects', '/prospects', Users],
      ['Mechanic CRM', '/mechanics', Wrench],
      ['Customer CRM', '/customers', UserRoundCheck],
      ['Campaigns', '/campaigns', Megaphone],
    ],
  ],
  [
    'Operations',
    [
      ['Unified Inbox', '/inbox', Inbox],
      ['AI Agents', '/agents', Bot],
      ['Automation Workflows', '/workflows', GitBranch],
      ['Knowledge Base', '/knowledge', BookOpen],
    ],
  ],
  [
    'Intelligence',
    [
      ['Analytics', '/analytics', ChartNoAxesCombined],
      ['API Usage', '/usage', Zap],
      ['Activity Logs', '/activity', Activity],
    ],
  ],
  [
    'Administration',
    [
      ['Integrations', '/integrations', Plug],
      ['Import & Export', '/data', ArrowDownUp],
      ['Settings', '/settings', Settings],
    ],
  ],
]
const pages = groups.flatMap(([, items]) => items)

function Shell() {
  const { user, profile, authReady } = useAuth()
  const { leads, campaigns, approvals, notice, dark, setDark } = useStore()
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [popup, setPopup] = useState('')
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPopup('search')
      }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-ink">
        <div className="flex items-center gap-2 text-sm font-bold text-muted">
          <Loader2 size={18} className="animate-spin text-orange" /> Loading AutoTech ResQ Growth OS…
        </div>
      </div>
    )
  }

  if (!user) {
    return <AuthScreen />
  }

  const pendingApprovals = approvals.filter((a) => a.status === 'pending')
  const initials = (profile?.displayName || user.email || 'AR')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {mobile && (
        <button
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <div
        className={`mx-auto lg:grid ${collapsed ? 'lg:grid-cols-[76px_minmax(0,1fr)]' : 'lg:grid-cols-[238px_minmax(0,1fr)]'}`}
      >
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-[238px] flex-col bg-navy text-[#dbe5f2] transition-transform lg:sticky lg:top-0 lg:h-dvh lg:w-auto lg:translate-x-0 ${mobile ? 'translate-x-0' : '-translate-x-full'}`}
        >
          <div className="flex h-[76px] shrink-0 items-center gap-3 border-b border-white/10 px-[18px]">
            <Mark />
            <div className={collapsed ? 'lg:hidden' : ''}>
              <div className="whitespace-nowrap font-display text-[17px] font-extrabold tracking-tight text-white">
                AutoTech ResQ
              </div>
              <div className="text-xs font-bold tracking-[.15em] text-[#f6a757]">GROWTH OS</div>
            </div>
          </div>
          <nav
            aria-label="Main navigation"
            className="min-h-0 flex-1 overflow-y-auto px-3 py-3 [scrollbar-width:thin] [scrollbar-color:#344a66_transparent]"
          >
            {groups.map(([label, items]) => (
              <div className="mb-3" key={label}>
                <p
                  className={`px-2.5 pb-1 pt-1 text-xs font-extrabold uppercase tracking-[.12em] text-[#a6b8cf] ${collapsed ? 'lg:hidden' : ''}`}
                >
                  {label}
                </p>
                {items.map(([name, path, Icon]) => (
                  <NavLink
                    key={path}
                    to={path}
                    end={path === '/'}
                    onClick={() => setMobile(false)}
                    title={name}
                    aria-label={name}
                    className={({ isActive }) =>
                      `relative flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-semibold transition ${
                        isActive
                          ? 'bg-[#302c33] text-[#ffc184] before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-orange'
                          : 'hover:bg-white/10 hover:text-white'
                      } ${collapsed ? 'lg:justify-center' : ''}`
                    }
                  >
                    <Icon className={stroke} />
                    <span className={collapsed ? 'lg:hidden' : ''}>{name}</span>
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <div className="shrink-0 border-t border-white/10 p-3">
            <button
              onClick={() => {
                setCollapsed(!collapsed)
                setMobile(false)
              }}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm font-semibold hover:bg-white/10"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <PanelLeftClose className={`${stroke} ${collapsed ? 'lg:rotate-180' : ''}`} />
              <span className={collapsed ? 'lg:hidden' : ''}>Collapse sidebar</span>
            </button>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex min-h-[68px] items-center justify-between gap-2 border-b border-rule bg-surface/95 px-3 backdrop-blur md:px-7">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                className={`${buttonIcon} lg:hidden`}
                aria-label="Open navigation"
                onClick={() => setMobile(true)}
              >
                <Menu size={20} />
              </button>
              <span className="hidden text-sm font-medium text-muted sm:inline">Workspace</span>
              <ChevronRight className="hidden size-4 text-muted sm:block" />
              <span className="truncate text-sm font-extrabold">
                {pages.find(([, p]) => p === location.pathname)?.[0] ?? 'Workspace'}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                onClick={() => {
                  setQuery('')
                  setPopup('search')
                }}
                aria-label="Search workspace"
                className="flex min-h-11 items-center gap-2 rounded-lg border border-rule bg-canvas px-3 text-sm text-muted lg:min-w-[230px]"
              >
                <Search size={17} />
                <span className="hidden flex-1 text-left lg:inline">Search workspace...</span>
                <kbd className="hidden items-center gap-1 rounded border border-rule bg-surface px-1.5 py-0.5 text-xs font-semibold lg:flex">
                  <Command size={12} /> K
                </kbd>
              </button>
              <button
                className={buttonIcon}
                aria-label={dark ? 'Light theme' : 'Dark theme'}
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun size={19} /> : <Moon size={19} />}
              </button>
              <button
                className={`${buttonIcon} relative`}
                aria-label="Notifications and approvals"
                onClick={() => setPopup('notifications')}
              >
                <Bell size={19} />
                {pendingApprovals.length > 0 && (
                  <span className="absolute right-2 top-2 size-2 rounded-full bg-orange" />
                )}
              </button>
              <button
                className="flex min-h-11 items-center gap-2 rounded-lg border-l border-rule pl-2 sm:pl-3"
                aria-label="Account and settings"
                onClick={() => navigate('/settings')}
              >
                <span className="grid size-8 place-items-center rounded-full bg-[#f9dfc3] text-xs font-extrabold text-navy">
                  {initials}
                </span>
                <span className="hidden max-w-[120px] truncate text-left text-sm font-extrabold sm:inline">
                  {profile?.displayName || 'Account'}
                </span>
                <ChevronDown className="hidden size-4 text-muted sm:block" />
              </button>
            </div>
          </header>

          <main className="mx-auto max-w-[1680px] px-4 pb-12 pt-6 md:px-7 md:pt-7">
            <EmailVerifyBanner />
            <Outlet />
          </main>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex max-w-[calc(100%-2.5rem)] items-center gap-2 rounded-xl border border-white/15 bg-navy px-4 py-3 text-sm font-bold text-white shadow-lg"
        >
          <Check size={18} className="text-orange" />
          {notice}
        </div>
      )}

      {popup === 'search' && (
        <Modal title="Search workspace" close={() => setPopup('')}>
          <input
            className={field}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, prospects or campaigns…"
            aria-label="Search query"
          />
          <div className="mt-3 space-y-1">
            {[
              ...pages.map(([name, path]) => ({ name, path, type: 'Page' })),
              ...leads.map((l) => ({
                name: l.name || l.business || 'Unnamed',
                path: `/prospects?q=${encodeURIComponent(l.name || l.business || '')}`,
                type: l.kind,
              })),
              ...campaigns.map((c) => ({ name: c.name, path: '/campaigns', type: 'Campaign' })),
            ]
              .filter((x) => x.name.toLowerCase().includes(query.trim().toLowerCase()))
              .slice(0, 10)
              .map((x) => (
                <Link
                  className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm hover:bg-soft"
                  key={x.name + x.path}
                  to={x.path}
                  onClick={() => setPopup('')}
                >
                  {x.name}
                  <span className={pill}>{x.type}</span>
                </Link>
              ))}
          </div>
        </Modal>
      )}

      {popup === 'notifications' && (
        <Modal title="Approvals & notifications" close={() => setPopup('')}>
          {pendingApprovals.length ? (
            <div className="space-y-2">
              {pendingApprovals.map((a) => (
                <div key={a.id} className="rounded-lg border border-rule p-3 text-sm">
                  <strong>{a.summary}</strong>
                  <span className="mt-0.5 block text-xs text-muted">{a.kind} · pending</span>
                </div>
              ))}
              <Link className={btn} to="/activity" onClick={() => setPopup('')}>
                Open approval queue
              </Link>
            </div>
          ) : (
            <Empty
              icon={Bell}
              title="No pending approvals"
              text="Campaign approval requests and workspace alerts appear here live."
            />
          )}
        </Modal>
      )}
    </div>
  )
}

const router = createBrowserRouter([
  {
    path: '/',
    Component: Shell,
    children: [
      { index: true, Component: OverviewPage },
      { path: 'command', Component: CommandPage },
      { path: 'discovery', Component: DiscoveryPage },
      { path: 'prospects', element: <CrmPage key="prospects" /> },
      { path: 'mechanics', element: <CrmPage key="mechanics" kind="Mechanic" /> },
      { path: 'customers', element: <CrmPage key="customers" kind="Customer" /> },
      { path: 'campaigns', Component: CampaignsPage },
      { path: 'inbox', Component: InboxPage },
      { path: 'agents', Component: AgentsPage },
      { path: 'workflows', Component: WorkflowsPage },
      { path: 'knowledge', Component: KnowledgePage },
      { path: 'analytics', Component: AnalyticsPage },
      { path: 'integrations', Component: IntegrationsPage },
      { path: 'usage', Component: UsagePage },
      { path: 'data', Component: DataPage },
      { path: 'activity', Component: ActivityPage },
      { path: 'settings', Component: SettingsPage },
      { path: 'login', Component: SettingsPage },
      {
        path: '*',
        element: (
          <Empty
            icon={CircleHelp}
            title="Page not found"
            text="This link does not match a workspace page."
          >
            <Link to="/" className={btn}>
              Back to overview
            </Link>
          </Empty>
        ),
      },
    ],
  },
])

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <RouterProvider router={router} />
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}
