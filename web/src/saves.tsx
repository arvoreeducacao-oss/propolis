import { type ReactNode, useCallback, useRef, useState } from 'react'
import { SaveError } from './components/save-error.js'
import { feel } from './phone/touch.js'

interface Failure {
  text: string
  retry?: () => void
}

export interface SaveOptions {
  retry?: boolean
  confirms?: boolean
}

export interface Saves {
  save: (
    place: string,
    text: string | ((error: unknown) => string),
    write: () => Promise<unknown>,
    options?: SaveOptions,
  ) => Promise<boolean>
  failed: (...places: string[]) => ReactNode
}

export function useSaves(): Saves {
  const [failures, setFailures] = useState<Record<string, Failure>>({})
  const attempts = useRef(new Map<string, number>())

  const save: Saves['save'] = useCallback(async (place, text, write, options = {}) => {
    const attempt = (attempts.current.get(place) ?? 0) + 1
    attempts.current.set(place, attempt)
    setFailures((current) => {
      const { [place]: cleared, ...others } = current
      return cleared ? others : current
    })
    try {
      await write()
      if (options.confirms) feel('done')
      return true
    } catch (error) {
      if (attempts.current.get(place) === attempt) {
        const retry = options.retry === false ? undefined : () => void save(place, text, write, options)
        setFailures((current) => ({
          ...current,
          [place]: { text: typeof text === 'string' ? text : text(error), retry },
        }))
        feel('wrong')
      }
      return false
    }
  }, [])

  const failed = (...places: string[]) => {
    const shown = places.flatMap((place) => {
      const failure = failures[place]
      return failure ? [{ place, ...failure }] : []
    })
    if (shown.length === 0) return null
    return shown.map(({ place, text, retry }) => <SaveError key={place} text={text} onRetry={retry} />)
  }

  return { save, failed }
}
