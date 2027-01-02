import {
  ArrowBendDownRightIcon,
  ArrowBendUpRightIcon,
  ArrowRightIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CaretUpIcon,
  CheckIcon,
  DotsThreeIcon,
  HashIcon,
  type Icon as PhosphorIcon,
  PlusIcon,
  XIcon,
} from '@phosphor-icons/react'
import { BarIcon, beside, Drawing } from './bar-icons.js'
import { drawings } from './icon-drawings.js'

const icons = {
  plus: PlusIcon,
  hash: HashIcon,
  slack: HashIcon,
  'caret-right': CaretRightIcon,
  'caret-left': CaretLeftIcon,
  'caret-down': CaretDownIcon,
  'caret-up': CaretUpIcon,
  check: CheckIcon,
  x: XIcon,
  'arrow-right': ArrowRightIcon,
  'bend-up-right': ArrowBendUpRightIcon,
  'bend-down-right': ArrowBendDownRightIcon,
  dots: DotsThreeIcon,
} satisfies Record<string, PhosphorIcon>

const onTheBar = ['requests', 'initiatives', 'archive', 'search'] as const

type BarName = (typeof onTheBar)[number]

const isOnTheBar = (name: string): name is BarName => onTheBar.some((candidate) => candidate === name)

const isDrawn = (name: string): name is keyof typeof drawings => Object.hasOwn(drawings, name)

export type IconName = keyof typeof icons | keyof typeof drawings | BarName | 'google' | 'slack-logo'

const brands: Record<'google' | 'slack-logo', string> = {
  google:
    'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z',
  'slack-logo':
    'M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zm10.122 2.521a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zm-1.268 0a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zm-2.523 10.122a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z',
}

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  if (name === 'google' || name === 'slack-logo') {
    return (
      <svg
        className="icon"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d={brands[name]} />
      </svg>
    )
  }
  if (isOnTheBar(name)) return <BarIcon name={name} size={size} />
  if (isDrawn(name)) return <Drawing shapes={drawings[name]} size={size} viewBox={beside} />
  const Glyph = icons[name]
  return <Glyph className="icon" size={size} weight="bold" aria-hidden="true" />
}

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" rx="30" fill="var(--logo-tile)" />
      <g transform="translate(13.35 13.35) scale(.733)">
        <path
          d="M33 48L45 61L65 38C84 17 68 13 50 13C29 13 13 29 13 50C13 71 29 87 50 87C67 87 81 77 85.5 62"
          fill="none"
          stroke="var(--logo-line)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="83.5" cy="41" r="10.5" fill="var(--logo-dot)" />
      </g>
    </svg>
  )
}
