import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { barIconText } from './bar-icons.js'
import { Icon } from './icons.js'

const shapesIn = (markup: string) => [...markup.matchAll(/\sd="[^"]+"/g)].map(([shape]) => shape)

describe('Icon', () => {
  it('shows on the computer the same drawing as the bar of the phone', () => {
    for (const name of ['requests', 'initiatives', 'archive', 'search'] as const) {
      const shapes = shapesIn(renderToStaticMarkup(createElement(Icon, { name })))
      expect(shapes.length).toBeGreaterThan(0)
      expect(shapes).toEqual(shapesIn(barIconText(name)))
    }
  })

  it('keeps the size it was asked for', () => {
    expect(renderToStaticMarkup(createElement(Icon, { name: 'archive', size: 17 }))).toContain('width="17"')
  })
})
