import { describe, expect, it } from 'vitest'
import { keyboardShown } from './keyboard.js'

describe('the keyboard of the phone', () => {
  it('is open when a field has the focus and the page lost its height', () => {
    expect(keyboardShown({ tallest: 844, height: 508, typing: true })).toBe(true)
  })

  it('is closed when only the bars of the browser moved', () => {
    expect(keyboardShown({ tallest: 844, height: 760, typing: true })).toBe(false)
  })

  it('is closed when the person put it away and the field kept the focus', () => {
    expect(keyboardShown({ tallest: 844, height: 844, typing: true })).toBe(false)
  })

  it('is closed when nothing is being typed', () => {
    expect(keyboardShown({ tallest: 844, height: 508, typing: false })).toBe(false)
  })
})
