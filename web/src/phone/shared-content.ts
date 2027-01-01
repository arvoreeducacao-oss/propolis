import { useEffect, useLayoutEffect, useRef, useState } from 'react'

type SharedPart =
  | { kind: 'text'; text: string }
  | { kind: 'file'; name: string; mime: string }
  | { kind: 'chunk'; base64: string }
  | { kind: 'end' }

export interface SharedContent {
  text: string
  files: File[]
}

interface ShareLimits {
  files: number
  bytes: number
}

interface ShareListener {
  arriving: () => void
  arrived: (content: SharedContent) => void
}

type PhoneAppHost = EventTarget & { ReactNativeWebView?: { postMessage: (message: string) => void } }

const READY_MESSAGE = 'tools-app-share-ready'
const SHARED_EVENT = 'toolsappshared'

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0))
}

export function receiveShared(
  limits: ShareLimits,
  { arriving, arrived }: ShareListener,
  host: PhoneAppHost = window,
): (() => void) | undefined {
  const app = host.ReactNativeWebView
  if (!app) return undefined
  const texts: string[] = []
  const files: { name: string; mime: string; size: number; room: number; pieces: Uint8Array<ArrayBuffer>[] }[] =
    []
  const addPiece = (base64: string) => {
    const file = files.at(-1)
    if (!file || file.size > file.room) return
    const piece = bytesOf(base64)
    file.size += piece.byteLength
    file.pieces.push(piece)
  }
  let started = false
  const hear = (event: Event) => {
    const part = (event as CustomEvent<SharedPart | undefined>).detail
    if (part?.kind === 'text') texts.push(part.text)
    if (part?.kind === 'file') {
      const room = files.length < limits.files ? limits.bytes : 0
      files.push({ name: part.name, mime: part.mime, size: 0, room, pieces: [] })
    }
    if (part?.kind === 'chunk') addPiece(part.base64)
    if (part?.kind === 'end') {
      stop()
      arrived({
        text: texts.join('\n\n'),
        files: files.map(({ name, mime, pieces }) => new File(pieces, name, { type: mime })),
      })
    } else if (!started) {
      started = true
      arriving()
    }
  }
  const stop = () => host.removeEventListener(SHARED_EVENT, hear)
  host.addEventListener(SHARED_EVENT, hear)
  app.postMessage(JSON.stringify({ type: READY_MESSAGE }))
  return stop
}

export function useSharedContent(
  fromApp: boolean,
  { files, bytes }: ShareLimits,
  take: (content: SharedContent) => void,
): boolean {
  const [arriving, setArriving] = useState(false)
  const latest = useRef(take)
  useLayoutEffect(() => {
    latest.current = take
  })
  useEffect(() => {
    if (!fromApp) return
    return receiveShared(
      { files, bytes },
      {
        arriving: () => setArriving(true),
        arrived: (content) => {
          setArriving(false)
          latest.current(content)
        },
      },
    )
  }, [fromApp, files, bytes])
  return arriving
}
