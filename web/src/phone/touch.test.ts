import { afterEach, describe, expect, it, vi } from 'vitest'
import { feel, touchOf } from './touch.js'

const control = ({ touch, matching = [] }: { touch?: string; matching?: string[] }) => ({
  dataset: touch ? { touch } : {},
  matches: (selector: string) => selector.split(', ').some((one) => matching.includes(one)),
})

describe('the answer to a touch', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('goes to the app that draws the page', () => {
    const toolsAppHaptic = vi.fn()
    vi.stubGlobal('window', { toolsAppHaptic })
    feel('done')
    expect(toolsAppHaptic.mock.calls).toEqual([['done']])
  })

  it('is nothing outside the app', () => {
    vi.stubGlobal('window', {})
    expect(() => feel('tap')).not.toThrow()
  })

  it('never breaks the page when the app refuses it', () => {
    vi.stubGlobal('window', {
      toolsAppHaptic: () => {
        throw new Error('gone')
      },
    })
    expect(() => feel('tap')).not.toThrow()
  })

  it.each([
    { what: 'a link', matching: ['a[href]'], touch: 'tap' },
    { what: 'a button that opens a sheet', matching: ['[aria-haspopup]'], touch: 'tap' },
    { what: 'a group that opens and closes', matching: ['[aria-expanded]'], touch: 'tap' },
    { what: 'an option of a list', matching: ['[role="option"]'], touch: 'pick' },
    { what: 'a switch', matching: ['[role="switch"]'], touch: 'pick' },
    { what: 'a stage that is not open', matching: ['[role="tab"][aria-selected="false"]'], touch: 'pick' },
    { what: 'a filter', matching: ['[aria-pressed]'], touch: 'pick' },
    { what: 'any other button', matching: [], touch: undefined },
  ])('$what: $touch', ({ matching, touch }) => {
    expect(touchOf(control({ matching }))).toBe(touch)
  })

  it('is the one the control asks for', () => {
    expect(touchOf(control({ touch: 'pick', matching: ['[aria-haspopup]'] }))).toBe('pick')
    expect(touchOf(control({ touch: 'none', matching: ['a[href]'] }))).toBeUndefined()
  })
})
