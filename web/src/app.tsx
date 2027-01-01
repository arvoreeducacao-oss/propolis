import { useCallback, useEffect, useState } from 'react'
import { ApiError, type AppConfig, api, type Me } from './api.js'
import { useCompact } from './compact.js'
import { Nav } from './components/nav.js'
import { Empty, EmptyState } from './components/ui.js'
import { AppDataProvider, useAppData } from './data.js'
import { detectLocale, I18nProvider, useI18n } from './i18n.js'
import { BoardPage, BoardSkeleton } from './pages/board.js'
import { InitiativeTaskPage } from './pages/initiative-task.js'
import { InitiativePage, InitiativesIndex } from './pages/initiatives.js'
import { ArchivePage, MinePage } from './pages/lists.js'
import { NewRequestPage } from './pages/new-request.js'
import { RequestPage } from './pages/request.js'
import { SettingsPage } from './pages/settings.js'
import { NEXT_PAGE_KEY, SignInPage } from './pages/signin.js'
import { appDrawsBar } from './phone/app-bar.js'
import { type Create, CreateContext } from './phone/create.js'
import { lastBoard } from './phone/last-board.js'
import { OpenFailed } from './phone/open-failed.js'
import { boardToOpen, placeAt } from './phone/places.js'
import { useRecentsForApp } from './phone/recents.js'
import { PhoneTabBar } from './phone/tab-bar.js'
import { Router, useRouter } from './router.js'
import { ThemeProvider } from './theme.js'

type Session =
  | { state: 'loading' }
  | { state: 'anonymous' }
  | { state: 'ready'; me: Me }
  | { state: 'failed'; trying: boolean }

export function App() {
  const [config, setConfig] = useState<AppConfig | undefined>(undefined)

  useEffect(() => {
    api<AppConfig>('/config')
      .then(setConfig)
      .catch(() => setConfig({ locale: 'en', mcpUrl: '' }))
  }, [])

  if (!config) return null
  return (
    <ThemeProvider>
      <I18nProvider locale={detectLocale(config.locale)}>
        <Router>
          <Gate config={config} />
        </Router>
      </I18nProvider>
    </ThemeProvider>
  )
}

function Gate({ config }: { config: AppConfig }) {
  const [session, setSession] = useState<Session>({ state: 'loading' })
  const { t } = useI18n()
  const compact = useCompact()

  useEffect(() => {
    document.title = t('app.name')
  }, [t])

  const open = useCallback(() => {
    setSession((current) => (current.state === 'failed' ? { ...current, trying: true } : current))
    api<Me>('/me')
      .then((me) => setSession({ state: 'ready', me }))
      .catch((error: unknown) =>
        setSession(
          error instanceof ApiError && error.status === 401
            ? { state: 'anonymous' }
            : { state: 'failed', trying: false },
        ),
      )
  }, [])

  useEffect(open, [open])

  if (session.state === 'loading') return null
  if (session.state === 'anonymous') return <SignInPage />
  if (session.state === 'failed' && compact) return <OpenFailed trying={session.trying} onRetry={open} />
  if (session.state === 'failed')
    return (
      <p className="empty" role="alert">
        {t('common.error')}
      </p>
    )
  return (
    <AppDataProvider me={session.me} config={config}>
      <Shell />
    </AppDataProvider>
  )
}

function Shell() {
  useRecentsForApp()
  const { navigate, path } = useRouter()
  const compact = useCompact()
  const [create, setCreate] = useState<Create>()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return
      if (event.key === 'c') {
        event.preventDefault()
        navigate('/new')
      }
      if (event.key === '/') {
        const search = document.getElementById('board-search')
        if (search) {
          event.preventDefault()
          search.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  return (
    <CreateContext.Provider value={setCreate}>
      <div className={`shell ${compact && placeAt(path) && !appDrawsBar() ? 'docked' : ''}`}>
        {compact ? null : <Nav />}
        <main className="main">
          <Routes />
        </main>
        {compact ? <PhoneTabBar create={create} /> : null}
      </div>
    </CreateContext.Provider>
  )
}

function Routes() {
  const { path, navigate } = useRouter()
  const { boards } = useAppData()
  const { t } = useI18n()
  const compact = useCompact()
  const segments = path.split('/').filter(Boolean).map(decodeURIComponent)
  const atStart = segments.length === 0
  const atBoards = segments.length === 1 && segments[0] === 'boards'
  const board = boardToOpen(boards?.boards ?? [], atBoards ? lastBoard() : undefined)?.id
  const start = board && `/b/${encodeURIComponent(board)}`
  const opening = atStart && compact ? '/mine' : atStart || atBoards ? start : undefined

  useEffect(() => {
    if (opening) navigate(opening, { replace: true })
  }, [opening, navigate])

  useEffect(() => {
    let next: string | null = null
    try {
      next = sessionStorage.getItem(NEXT_PAGE_KEY)
      sessionStorage.removeItem(NEXT_PAGE_KEY)
    } catch {
      next = null
    }
    if (next?.startsWith('/') && !next.startsWith('//')) navigate(next, { replace: true })
  }, [navigate])

  const [first, second, third, fourth] = segments
  if (first === 'b' && second && third === 'settings') return <SettingsPage key={second} boardId={second} />
  if (first === 'b' && second && !third) return <BoardPage key={second} boardId={second} />
  if (first === 'r' && second && !third) return <RequestPage key={second} requestId={second} />
  if (first === 'b' && second && third === 'new') return <NewRequestPage key={second} boardId={second} />
  if (first === 'new' && !second) return <NewRequestPage />
  if (first === 'mine' && !second) return <MinePage />
  if (first === 'archive' && !second) return <ArchivePage />
  if (first === 'initiatives' && !second) return <InitiativesIndex />
  if (first === 'initiatives' && second && !third)
    return <InitiativePage key={second} initiativeId={second} />
  if (first === 'initiatives' && second && third === 't' && fourth)
    return <InitiativeTaskPage key={`${second}/${fourth}`} initiativeId={second} number={fourth} />
  if (atStart && compact) return null
  if (atStart || atBoards) {
    if (!boards || board) return <BoardSkeleton />
    return (
      <div className="board-empty">
        <EmptyState icon="hexagon" title={t('home.emptyTitle')}>
          {t('home.emptyText')}
        </EmptyState>
      </div>
    )
  }
  return <Empty>{t('common.notFound')}</Empty>
}
