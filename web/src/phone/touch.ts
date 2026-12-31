export type Touch = 'tap' | 'pick' | 'done' | 'wrong'

interface Control {
  dataset: { touch?: string }
  matches: (selector: string) => boolean
}

declare global {
  interface Window {
    toolsAppHaptic?: (touch: Touch) => void
  }
}

const CONTROL = '[data-touch], a[href], button, [role="option"]'
const PICKS = '[role="option"], [role="switch"], [role="tab"][aria-selected="false"], [aria-pressed]'
const TAPS = 'a[href], [aria-haspopup], [aria-expanded]'
const CHOICES = 'select, input[type="radio"], input[type="checkbox"]'

export function feel(touch: Touch): void {
  try {
    window.toolsAppHaptic?.(touch)
  } catch {
    return
  }
}

export function touchOf(control: Control): Touch | undefined {
  const { touch } = control.dataset
  if (touch === 'tap' || touch === 'pick') return touch
  if (touch) return undefined
  if (control.matches(PICKS)) return 'pick'
  return control.matches(TAPS) ? 'tap' : undefined
}

export function feelTouches(): void {
  document.addEventListener(
    'click',
    ({ target }) => {
      const control = target instanceof Element ? target.closest<HTMLElement>(CONTROL) : null
      const touch = control && touchOf(control)
      if (touch) feel(touch)
    },
    true,
  )
  document.addEventListener('change', ({ target }) => {
    if (target instanceof Element && target.matches(CHOICES)) feel('pick')
  })
}

export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text)
  feel('done')
}
