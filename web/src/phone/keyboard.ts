import { useEffect } from 'react'

const SMALLEST_KEYBOARD = 120
const NOT_TYPED = ['checkbox', 'radio', 'button', 'file', 'range']

export function keyboardShown({
  tallest,
  height,
  typing,
}: {
  tallest: number
  height: number
  typing: boolean
}): boolean {
  return typing && tallest - height > SMALLEST_KEYBOARD
}

function isTyping(): boolean {
  const active = document.activeElement
  return (
    active instanceof HTMLTextAreaElement ||
    (active instanceof HTMLInputElement && !NOT_TYPED.includes(active.type))
  )
}

export function useKeyboardMark(on: boolean): void {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!on || !viewport) return
    const root = document.documentElement
    let { width } = viewport
    let tallest = Math.max(viewport.height, window.innerHeight)
    const measure = () => {
      if (Math.abs(viewport.scale - 1) > 0.01) return
      if (viewport.width !== width) {
        width = viewport.width
        tallest = viewport.height
      }
      tallest = Math.max(tallest, viewport.height)
      const shown = keyboardShown({ tallest, height: viewport.height, typing: isTyping() })
      root.toggleAttribute('data-keyboard', shown)
    }
    measure()
    viewport.addEventListener('resize', measure)
    document.addEventListener('focusin', measure)
    document.addEventListener('focusout', measure)
    return () => {
      viewport.removeEventListener('resize', measure)
      document.removeEventListener('focusin', measure)
      document.removeEventListener('focusout', measure)
      root.removeAttribute('data-keyboard')
    }
  }, [on])
}
