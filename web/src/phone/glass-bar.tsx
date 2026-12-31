import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { Link } from '../router.js'
import { createGlassLens, type GlassLens } from './glass-lens.js'

export interface GlassBarItem {
  id: string
  label: string
  to: string
  badge?: number
  icon: (on: boolean) => ReactNode
}

function Face({ item: { label, badge, icon }, on }: { item: GlassBarItem; on: boolean }) {
  return (
    <>
      {icon(on)}
      <span>{label}</span>
      {badge ? <b className="glass-bar-badge">{badge}</b> : null}
    </>
  )
}

export function GlassBar({
  label,
  items,
  active,
  onStep,
  onPick,
  action,
}: {
  label: string
  items: readonly GlassBarItem[]
  active: string
  onStep: () => void
  onPick: (id: string, dragged: boolean) => void
  action: { label: string; icon: ReactNode; onPick: () => void }
}) {
  const nav = useRef<HTMLElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const lens = useRef<HTMLDivElement>(null)
  const faces = useRef<HTMLDivElement>(null)
  const glass = useRef<GlassLens | null>(null)
  const latest = useRef({ items, onStep, onPick })
  useLayoutEffect(() => {
    latest.current = { items, onStep, onPick }
  })
  const count = items.length
  const index = Math.max(
    0,
    items.findIndex(({ id }) => id === active),
  )
  useLayoutEffect(() => {
    if (!nav.current || !row.current || !lens.current || !faces.current) return
    const made = createGlassLens({
      nav: nav.current,
      row: row.current,
      lens: lens.current,
      faces: faces.current,
      count,
      onStep: () => latest.current.onStep(),
      onPick: (at, dragged) => {
        const item = latest.current.items[at]
        if (item) latest.current.onPick(item.id, dragged)
      },
    })
    glass.current = made
    return () => {
      glass.current = null
      made.stop()
    }
  }, [count])
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new count makes a new lens, which has to learn the place
  useLayoutEffect(() => glass.current?.select(index), [index, count])
  return (
    <div className="glass-dock">
      <nav ref={nav} className="glass glass-bar" aria-label={label}>
        <div ref={row} className="glass-bar-row">
          {items.map((item) => (
            <Link
              key={item.id}
              to={item.to}
              className="glass-bar-item"
              aria-current={item.id === active ? 'page' : undefined}
              draggable={false}
              data-touch="none"
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return
                event.preventDefault()
                onPick(item.id, false)
              }}
            >
              <Face item={item} on={item.id === active} />
            </Link>
          ))}
        </div>
        <div ref={lens} className="glass-bar-lens" aria-hidden="true">
          <div ref={faces} className="glass-bar-faces">
            {items.map((item) => (
              <span key={item.id} className="glass-bar-item">
                <Face item={item} on />
              </span>
            ))}
          </div>
        </div>
      </nav>
      <button
        type="button"
        className="glass glass-round"
        aria-label={action.label}
        data-touch="tap"
        onClick={action.onPick}
      >
        {action.icon}
      </button>
    </div>
  )
}
