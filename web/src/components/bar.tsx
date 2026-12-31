import { type ReactNode, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useI18n } from '../i18n.js'
import { useRouter } from '../router.js'
import { AccountMenu } from './account.js'
import { Icon } from './icons.js'
import { Popover } from './popover.js'

export function Bar({ back, children }: { back?: string; children: ReactNode }) {
  const { t } = useI18n()
  const { goBack } = useRouter()
  return (
    <div className="bar">
      {back ? (
        <button
          type="button"
          className="icon-button phone-only bar-lead"
          aria-label={t('common.back')}
          data-touch="tap"
          onClick={() => goBack(back)}
        >
          <Icon name="caret-left" size={20} />
        </button>
      ) : null}
      {children}
      {back ? null : <AccountMenu place="bar" />}
    </div>
  )
}

export function BarMenu({
  label,
  trigger,
  className,
  children,
}: {
  label: string
  trigger: ReactNode
  className: string
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={className}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open ? (
        <Popover anchor={anchor} label={label} className="menu" onClose={() => setOpen(false)}>
          {children(() => setOpen(false))}
        </Popover>
      ) : null}
    </>
  )
}

export function BarSearch({
  id,
  label,
  shortcut,
  value,
  onChange,
}: {
  id?: string
  label: string
  shortcut?: string
  value: string
  onChange: (next: string) => void
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(value !== '')
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  const show = () => {
    flushSync(() => setOpen(true))
    input.current?.focus()
  }
  const hide = () => {
    onChange('')
    flushSync(() => setOpen(false))
    button.current?.focus()
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-button phone-only bar-search-button"
        aria-label={label}
        aria-expanded={open}
        onClick={show}
      >
        <Icon name="search" size={20} />
      </button>
      <div className={`bar-search ${open ? 'open' : ''}`}>
        <label className="search">
          <Icon name="search" size={15} />
          <input
            ref={input}
            id={id}
            type="search"
            enterKeyHint="search"
            placeholder={label}
            aria-label={label}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          {shortcut ? <kbd>{shortcut}</kbd> : null}
        </label>
        <button
          type="button"
          className="icon-button phone-only"
          aria-label={t('nav.closeSearch')}
          onClick={hide}
        >
          <Icon name="x" size={18} />
        </button>
      </div>
    </>
  )
}
