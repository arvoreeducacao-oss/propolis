import { describe, expect, it } from 'vitest'
import { receiveShared, type SharedContent } from './shared-content.js'

const limits = { files: 2, bytes: 20 }

function phoneApp() {
  const asked: string[] = []
  const heard: (SharedContent | 'arriving')[] = []
  const host = Object.assign(new EventTarget(), {
    ReactNativeWebView: { postMessage: (message: string) => void asked.push(message) },
  })
  const give = (detail: unknown) => host.dispatchEvent(new CustomEvent('toolsappshared', { detail }))
  const stop = receiveShared(
    limits,
    { arriving: () => heard.push('arriving'), arrived: (content) => heard.push(content) },
    host,
  )
  return { asked, heard, give, stop }
}

describe('what a phone app shares', () => {
  it('asks the app, and joins the pieces of each image', async () => {
    const { asked, heard, give } = phoneApp()
    expect(asked).toEqual(['{"type":"tools-app-share-ready"}'])
    give({ kind: 'text', text: 'the button is cut' })
    give({ kind: 'file', name: 'one.png', mime: 'image/png' })
    give({ kind: 'chunk', base64: btoa('first ') })
    give({ kind: 'chunk', base64: btoa('half') })
    give({ kind: 'file', name: 'two.jpg', mime: 'image/jpeg' })
    give({ kind: 'chunk', base64: btoa('other') })
    expect(heard).toEqual(['arriving'])
    give({ kind: 'end' })
    const last = heard.at(-1) as SharedContent
    expect(last.text).toBe('the button is cut')
    expect(last.files.map(({ name, type }) => [name, type])).toEqual([
      ['one.png', 'image/png'],
      ['two.jpg', 'image/jpeg'],
    ])
    expect(await Promise.all(last.files.map((file) => file.text()))).toEqual(['first half', 'other'])
  })

  it('keeps no more of an image than the page needs to refuse it', () => {
    const { heard, give } = phoneApp()
    for (const name of ['big.png', 'small.png', 'extra.png']) {
      give({ kind: 'file', name, mime: 'image/png' })
      for (let piece = 0; piece < (name === 'big.png' ? 9 : 2); piece++)
        give({ kind: 'chunk', base64: btoa('8 bytes!') })
    }
    give({ kind: 'end' })
    const last = heard.at(-1) as SharedContent
    expect(last.files.map(({ size }) => size)).toEqual([24, 16, 8])
  })

  it('hears each share once', () => {
    const { heard, give } = phoneApp()
    give({ kind: 'end' })
    give({ kind: 'text', text: 'late' })
    expect(heard).toEqual([{ text: '', files: [] }])
  })

  it('stops hearing when the page leaves', () => {
    const { heard, give, stop } = phoneApp()
    stop?.()
    give({ kind: 'text', text: 'late' })
    expect(heard).toEqual([])
  })

  it('does nothing in an ordinary browser', () => {
    const listener = { arriving: () => undefined, arrived: () => undefined }
    expect(receiveShared(limits, listener, new EventTarget())).toBeUndefined()
  })
})
