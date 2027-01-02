import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { barIconText, type IconPath } from './bar-icons.js'
import { drawings } from './icon-drawings.js'
import { Icon, type IconName } from './icons.js'

const shapesIn = (markup: string) => [...markup.matchAll(/\sd="[^"]+"/g)].map(([shape]) => shape)

describe('Icon', () => {
  it('shows on the computer the same drawing as the bar of the phone', () => {
    for (const name of ['requests', 'initiatives', 'archive', 'search'] as const) {
      const shapes = shapesIn(renderToStaticMarkup(createElement(Icon, { name })))
      expect(shapes.length).toBeGreaterThan(0)
      expect(shapes).toEqual(shapesIn(barIconText(name)))
    }
  })

  it('shows the drawing of each name in the same line as the bar', () => {
    for (const [name, shapes] of Object.entries<IconPath[]>(drawings)) {
      const markup = renderToStaticMarkup(createElement(Icon, { name: name as IconName }))
      expect(markup).toContain('viewBox="1 1 22 22"')
      expect(shapesIn(markup)).toEqual(shapes.map(({ d }) => ` d="${d}"`))
    }
  })

  it('keeps the size it was asked for', () => {
    expect(renderToStaticMarkup(createElement(Icon, { name: 'archive', size: 17 }))).toContain('width="17"')
  })
})
