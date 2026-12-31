import { createContext, useContext, useLayoutEffect, useRef } from 'react'

export interface Create {
  label: string
  run: () => void
}

export const CreateContext = createContext<(create: Create | undefined) => void>(() => {})

export function useCreate(label: string | undefined, run: () => void): void {
  const offer = useContext(CreateContext)
  const latest = useRef(run)
  useLayoutEffect(() => {
    latest.current = run
  })
  useLayoutEffect(() => {
    if (label === undefined) return
    offer({ label, run: () => latest.current() })
    return () => offer(undefined)
  }, [offer, label])
}
