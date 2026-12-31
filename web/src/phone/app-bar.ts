import { useLayoutEffect, useRef } from 'react'

export interface AppBarAction {
  id: string
  label: string
  icon: string
}

export interface AppBarItem extends AppBarAction {
  iconOn?: string
  badge?: number
}

export interface AppBar {
  items: AppBarItem[]
  active: string
  action: AppBarAction
}

declare global {
  interface Window {
    toolsAppBar?: { version: number; show: (bar: AppBar) => void; hide: () => void }
  }
}

export const appBarEvent = 'toolsappbar'

const FIRST_SYSTEM_BAR = 2

interface Raised {
  bar: AppBar
  choose: (id: string) => void
}

const raised: Raised[] = []
let drawn: string | null = null
let covers = 0
let settling = false

export function appDrawsBar(): boolean {
  return typeof window !== 'undefined' && (window.toolsAppBar?.version ?? 0) >= FIRST_SYSTEM_BAR
}

function settle(): void {
  settling = false
  const app = window.toolsAppBar
  if (!app) return
  const bar = covers === 0 ? (raised.at(-1)?.bar ?? null) : null
  const next = bar && JSON.stringify(bar)
  if (next === drawn) return
  drawn = next
  if (bar) app.show(bar)
  else app.hide()
}

function settleSoon(): void {
  if (settling || !appDrawsBar()) return
  settling = true
  queueMicrotask(settle)
}

export function coverAppBar(): () => void {
  covers += 1
  settleSoon()
  return () => {
    covers -= 1
    settleSoon()
  }
}

function onChosen(event: Event): void {
  const id: unknown = event instanceof CustomEvent ? event.detail : null
  const last = raised.at(-1)
  if (!last || drawn === null || typeof id !== 'string') return
  if (last.bar.items.some((item) => item.id === id)) drawn = JSON.stringify({ ...last.bar, active: id })
  last.choose(id)
}

export function raiseAppBar(raising: Raised): () => void {
  if (raised.length === 0) window.addEventListener(appBarEvent, onChosen)
  raised.push(raising)
  settleSoon()
  return () => {
    raised.splice(raised.lastIndexOf(raising), 1)
    if (raised.length === 0) window.removeEventListener(appBarEvent, onChosen)
    settleSoon()
  }
}

export function useAppBar({ bar, choose }: Raised): void {
  const latest = useRef(choose)
  useLayoutEffect(() => {
    latest.current = choose
  })
  const wanted = JSON.stringify(bar)
  useLayoutEffect(
    () => raiseAppBar({ bar: JSON.parse(wanted) as AppBar, choose: (id) => latest.current(id) }),
    [wanted],
  )
}

export function useCoverAppBar(covering: boolean): void {
  useLayoutEffect(() => (covering ? coverAppBar() : undefined), [covering])
}
