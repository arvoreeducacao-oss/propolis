import { useAppData } from '../data.js'
import { useI18n } from '../i18n.js'
import { Link, useRouter } from '../router.js'
import { AccountMenu } from './account.js'
import { Icon, Logo } from './icons.js'

export function Nav() {
  const { t } = useI18n()
  const { path } = useRouter()
  const { boards } = useAppData()
  const boardMatch = path.match(/^\/b\/([^/]+)/)
  const requestMatch = path.match(/^\/r\/([^/]+)/)
  const requestId = requestMatch ? decodeURIComponent(requestMatch[1] ?? '') : undefined
  const managed = (boards?.boards ?? []).filter((board) => board.canManage)
  const activeBoard = boardMatch
    ? decodeURIComponent(boardMatch[1] ?? '')
    : boards?.boards.find((board) => requestId?.startsWith(board.prefix))?.id

  return (
    <nav className="nav" aria-label={t('nav.main')}>
      <Link to="/" className="brand">
        <Logo size={28} />
        <span>{t('app.name')}</span>
      </Link>
      <Link to="/new" className={`nav-new ${path === '/new' ? 'active' : ''}`}>
        <Icon name="plus" size={15} />
        {t('nav.new')}
        <kbd>C</kbd>
      </Link>
      <Link to="/mine" className={`nav-item ${path === '/mine' ? 'active' : ''}`}>
        <Icon name="requests" size={17} />
        {t('nav.mine')}
        {boards && boards.mine > 0 ? <span className="nav-count hot">{boards.mine}</span> : null}
      </Link>
      <Link to="/archive" className={`nav-item ${path === '/archive' ? 'active' : ''}`}>
        <Icon name="archive" size={17} />
        {t('nav.archive')}
      </Link>
      <Link
        to="/initiatives"
        className={`nav-item ${path === '/initiatives' || path.startsWith('/initiatives/') ? 'active' : ''}`}
      >
        <Icon name="initiatives" size={17} />
        {t('nav.initiatives')}
      </Link>
      <div className="nav-heading">{t('nav.boards')}</div>
      {managed.map((board) => (
        <Link
          key={board.id}
          to={`/b/${encodeURIComponent(board.id)}`}
          className={`nav-item board-item ${activeBoard === board.id ? 'active' : ''}`}
          aria-current={activeBoard === board.id ? 'page' : undefined}
        >
          {board.restricted ? (
            <span className="board-lock">
              <Icon name="lock" size={13} />
            </span>
          ) : (
            <span className="board-dot" />
          )}
          {board.name}
          {board.restricted ? <span className="visually-hidden">, {t('board.restricted')}</span> : null}
          <span className="nav-count">{board.openCount}</span>
        </Link>
      ))}
      <div className="account">
        <AccountMenu place="nav" />
      </div>
    </nav>
  )
}
