import { describe, expect, it } from 'vitest'
import { boardToOpen, placeAt, places, placesFor } from './places.js'

const open = { id: 'tech', canManage: true }
const other = { id: 'shop', canManage: true }
const closed = { id: 'team', canManage: false }

describe('the places of the bar', () => {
  it.each([
    ['/', 'requests'],
    ['/mine', 'requests'],
    ['/boards', 'boards'],
    ['/b/tech', 'boards'],
    ['/b/tech/', 'boards'],
    ['/initiatives', 'initiatives'],
    ['/initiatives/store', 'initiatives'],
    ['/archive', 'archive'],
  ])('%s belongs to %s', (path, id) => {
    expect(placeAt(path)).toBe(id)
  })

  it.each(['/r/TEC-1', '/new', '/b/tech/new', '/b/tech/settings', '/initiatives/store/t/3', '/anything'])(
    '%s has no bar',
    (path) => {
      expect(placeAt(path)).toBeUndefined()
    },
  )

  it('opens a page that the bar itself recognizes', () => {
    for (const place of places) expect(placeAt(place.path)).toBe(place.id)
  })

  it('hides the boards only from a person who is known to have none', () => {
    const ids = (boards: (typeof open)[] | undefined) => placesFor(boards).map((place) => place.id)
    expect(ids(undefined)).toContain('boards')
    expect(ids([closed, open])).toContain('boards')
    expect(ids([closed])).toEqual(['requests', 'initiatives', 'archive'])
    expect(ids([])).toEqual(['requests', 'initiatives', 'archive'])
  })

  it('returns to the last board, unless the person can no longer open it', () => {
    expect(boardToOpen([open, other], 'shop')).toBe(other)
    expect(boardToOpen([open, closed], 'team')).toBe(open)
    expect(boardToOpen([open, other], undefined)).toBe(open)
    expect(boardToOpen([closed], 'team')).toBeUndefined()
  })
})
