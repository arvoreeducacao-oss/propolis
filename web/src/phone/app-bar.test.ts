import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type AppBar, appBarEvent, coverAppBar, raiseAppBar } from './app-bar.js'

const item = (id: string) => ({ id, label: id, icon: '<svg></svg>' })
const barOn = (active: string): AppBar => ({
  items: [item('requests'), item('boards')],
  active,
  action: item('new'),
})

const calls: string[] = []
const releases: (() => void)[] = []
const settled = () => Promise.resolve()

function raise(bar: AppBar, choose: (id: string) => void = () => undefined) {
  const release = raiseAppBar({ bar, choose })
  releases.push(release)
  return () => {
    releases.splice(releases.indexOf(release), 1)
    release()
  }
}

function touch(id: string) {
  window.dispatchEvent(new CustomEvent(appBarEvent, { detail: id }))
}

beforeEach(() => {
  calls.length = 0
  vi.stubGlobal(
    'window',
    Object.assign(new EventTarget(), {
      toolsAppBar: {
        version: 2,
        show: (bar: AppBar) => calls.push(bar.active),
        hide: () => calls.push('hidden'),
      },
    }),
  )
})

afterEach(async () => {
  for (const release of releases.splice(0)) release()
  await settled()
  vi.unstubAllGlobals()
})

describe('the bar the app draws', () => {
  it('stays where it is while one page takes the place of another', async () => {
    const leave = raise(barOn('requests'))
    await settled()
    leave()
    raise(barOn('requests'))
    await settled()
    expect(calls).toEqual(['requests'])
  })

  it('leaves with the page that asked for it', async () => {
    const leave = raise(barOn('requests'))
    await settled()
    leave()
    await settled()
    expect(calls).toEqual(['requests', 'hidden'])
  })

  it('goes away while a sheet is open, and returns only when the last one closes', async () => {
    raise(barOn('requests'))
    await settled()
    const closeSheet = coverAppBar()
    await settled()
    const closeList = coverAppBar()
    closeList()
    await settled()
    closeSheet()
    await settled()
    expect(calls).toEqual(['requests', 'hidden', 'requests'])
  })

  it('asks again when the number changes', async () => {
    const leave = raise(barOn('requests'))
    await settled()
    leave()
    raise({ ...barOn('requests'), items: [{ ...item('requests'), badge: 3 }, item('boards')] })
    await settled()
    expect(calls).toEqual(['requests', 'requests'])
  })

  it('tells the page what was touched, and does not repeat what the app already drew', async () => {
    const chosen: string[] = []
    const leave = raise(barOn('requests'), (id) => chosen.push(id))
    await settled()
    touch('boards')
    leave()
    raise(barOn('boards'), (id) => chosen.push(id))
    await settled()
    touch('boards')
    expect(chosen).toEqual(['boards', 'boards'])
    expect(calls).toEqual(['requests'])
  })

  it('does not answer a touch that arrives after a sheet covered it', async () => {
    const chosen: string[] = []
    raise(barOn('requests'), (id) => chosen.push(id))
    await settled()
    const closeSheet = coverAppBar()
    await settled()
    touch('boards')
    closeSheet()
    expect(chosen).toEqual([])
  })

  it.each([
    { from: 'a browser that has no such bar', app: {} },
    { from: 'an app whose bar is not the one of the system', app: { toolsAppBar: { version: 1 } } },
  ])('asks nothing of $from', async ({ app }) => {
    vi.stubGlobal('window', Object.assign(new EventTarget(), app))
    raise(barOn('requests'))
    coverAppBar()()
    await settled()
    expect(calls).toEqual([])
  })
})
