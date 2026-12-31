import { useRef, useState } from 'react'
import { useAppData } from '../data.js'
import { type MessageKey, useI18n } from '../i18n.js'
import { THEME_PREFERENCES, type ThemePreference, useTheme } from '../theme.js'
import { Icon, type IconName } from './icons.js'
import { Popover } from './popover.js'
import { Avatar } from './ui.js'

const THEME_ICON: Record<ThemePreference, IconName> = { system: 'monitor', light: 'sun', dark: 'moon' }

function AccountChoices() {
  const { t } = useI18n()
  const { me } = useAppData()
  const { preference, setPreference } = useTheme()

  const signOut = async () => {
    await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined)
    window.location.assign('/')
  }

  return (
    <>
      <div className="menu-head">
        <b>{me.name}</b>
        {me.email ? <span>{me.email}</span> : null}
        <span className="phone-only">
          {me.slackConnected ? t('nav.slackConnected') : t('nav.slackMissing')}
        </span>
      </div>
      <div className="menu-group">
        <div className="menu-label" id="theme-label">
          {t('menu.theme')}
        </div>
        <fieldset className="segmented wide" aria-labelledby="theme-label">
          {THEME_PREFERENCES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={preference === option}
              className={preference === option ? 'on' : ''}
              onClick={() => setPreference(option)}
            >
              <Icon name={THEME_ICON[option]} size={14} />
              {t(`theme.${option}` as MessageKey)}
            </button>
          ))}
        </fieldset>
      </div>
      <button type="button" className="menu-item" onClick={signOut}>
        <Icon name="sign-out" size={15} />
        {t('menu.signOut')}
      </button>
    </>
  )
}

export function AccountMenu({ place }: { place: 'nav' | 'bar' }) {
  const { t } = useI18n()
  const { me } = useAppData()
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={place === 'nav' ? 'account-button' : 'bar-account phone-only'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('menu.account')}
        onClick={() => setOpen(!open)}
      >
        <Avatar person={me} />
        {place === 'nav' ? (
          <>
            <span className="who">
              {me.name}
              <span>
                <Icon name="slack" size={12} />
                {me.slackConnected ? t('nav.slackConnected') : t('nav.slackMissing')}
              </span>
            </span>
            <Icon name="dots" size={16} />
          </>
        ) : null}
      </button>
      {open ? (
        <Popover anchor={anchor} label={t('menu.account')} onClose={() => setOpen(false)} className="menu">
          <AccountChoices />
        </Popover>
      ) : null}
    </>
  )
}
