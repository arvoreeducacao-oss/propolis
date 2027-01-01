import { useEffect, useRef } from 'react'
import { useApi } from '../hooks.js'
import type { MineTurns } from '../pages/lists.js'

export const RECENTS_MESSAGE = 'tools-app-recents'

type TurnItem = MineTurns[keyof MineTurns][number]
type ListedItem = Pick<TurnItem, 'group' | 'reason'> & {
  request: Pick<TurnItem['request'], 'id' | 'title' | 'updatedAt'>
}

const KEPT = 30
const REFRESH_MS = 60_000

export interface RecentRequest {
  id: string
  title: string
  note: string
  at: number
  state?: 'waits' | 'works'
}

function stateOf({ group, reason }: Pick<TurnItem, 'group' | 'reason'>): RecentRequest['state'] {
  if (group === 'yours' || reason === 'your_reply') return 'waits'
  return group === 'agent' ? 'works' : undefined
}

export function recentRequests(turns: Record<keyof MineTurns, ListedItem[]>): RecentRequest[] {
  return [...turns.yours, ...turns.waiting, ...turns.agent, ...turns.asked]
    .map((item) => {
      const state = stateOf(item)
      const { id, title, updatedAt } = item.request
      return { id, title, note: id, at: Date.parse(updatedAt), ...(state ? { state } : {}) }
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, KEPT)
}

function phoneApp(): { postMessage: (message: string) => void } | undefined {
  return (window as { ReactNativeWebView?: { postMessage: (message: string) => void } }).ReactNativeWebView
}

export function useRecentsForApp(): void {
  const turns = useApi<MineTurns>(phoneApp() ? '/mine' : null, REFRESH_MS).data
  const told = useRef('')
  useEffect(() => {
    if (!turns) return
    const message = JSON.stringify({ type: RECENTS_MESSAGE, items: recentRequests(turns) })
    if (message === told.current) return
    told.current = message
    phoneApp()?.postMessage(message)
  }, [turns])
}
