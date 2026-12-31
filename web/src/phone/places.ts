import type { BoardWithCount } from '../api.js'
import type { MessageKey } from '../i18n.js'

export type PlaceId = 'requests' | 'boards' | 'initiatives' | 'archive'

export interface Place {
  id: PlaceId
  label: MessageKey
  path: string
  holds: RegExp
}

export const places: readonly Place[] = [
  { id: 'requests', label: 'nav.requests', path: '/mine', holds: /^\/(mine)?\/?$/ },
  { id: 'boards', label: 'nav.boards', path: '/boards', holds: /^\/(boards|b\/[^/]+)\/?$/ },
  {
    id: 'initiatives',
    label: 'nav.initiatives',
    path: '/initiatives',
    holds: /^\/initiatives(\/[^/]+)?\/?$/,
  },
  { id: 'archive', label: 'nav.archive', path: '/archive', holds: /^\/archive\/?$/ },
]

export function placeAt(path: string): PlaceId | undefined {
  return places.find((place) => place.holds.test(path))?.id
}

type Openable = Pick<BoardWithCount, 'id' | 'canManage'>

export function placesFor(boards: Openable[] | undefined): readonly Place[] {
  const without = boards !== undefined && !boards.some((board) => board.canManage)
  return without ? places.filter((place) => place.id !== 'boards') : places
}

export function boardToOpen<T extends Openable>(boards: T[], last: string | undefined): T | undefined {
  const open = boards.filter((board) => board.canManage)
  return open.find((board) => board.id === last) ?? open[0]
}
