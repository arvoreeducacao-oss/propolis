import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n.js'
import { Icon } from './icons.js'

export const MAX_IMAGES = 5
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
export const SHARE_LIMITS = { files: MAX_IMAGES, bytes: MAX_IMAGE_BYTES }

export interface PickedImage {
  file: File
  preview: string
}

export function useImagePicks() {
  const [images, setImages] = useState<PickedImage[]>([])
  const [rejected, setRejected] = useState(false)
  const previews = useRef<string[]>([])
  previews.current = images.map((image) => image.preview)

  useEffect(
    () => () => {
      for (const preview of previews.current) URL.revokeObjectURL(preview)
    },
    [],
  )

  const add = (files: File[]) => {
    const accepted = files.filter((file) => IMAGE_TYPES.includes(file.type) && file.size <= MAX_IMAGE_BYTES)
    const kept = accepted.slice(0, Math.max(0, MAX_IMAGES - images.length))
    setRejected(kept.length < files.length)
    if (kept.length === 0) return
    setImages([...images, ...kept.map((file) => ({ file, preview: URL.createObjectURL(file) }))])
  }

  const remove = (preview: string) => {
    URL.revokeObjectURL(preview)
    setImages(images.filter((image) => image.preview !== preview))
    setRejected(false)
  }

  const clear = () => {
    for (const image of images) URL.revokeObjectURL(image.preview)
    setImages([])
    setRejected(false)
  }

  return { images, rejected, add, remove, clear }
}

export function withImages(part: string, payload: unknown, images: PickedImage[]): unknown {
  if (images.length === 0) return payload
  const form = new FormData()
  form.set(part, JSON.stringify(payload))
  for (const image of images) form.append('images', image.file, image.file.name)
  return form
}

export function ImagePicks({
  images,
  onRemove,
}: {
  images: PickedImage[]
  onRemove: (preview: string) => void
}) {
  const { t } = useI18n()
  if (images.length === 0) return null
  return (
    <div className="image-picks">
      {images.map((image) => (
        <div className="image-pick" key={image.preview}>
          <img src={image.preview} alt={image.file.name} />
          <button
            type="button"
            className="button tiny"
            aria-label={t('new.removeImage', { name: image.file.name })}
            onClick={() => onRemove(image.preview)}
          >
            <Icon name="x" size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}
