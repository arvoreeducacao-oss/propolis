import { useState } from 'react'
import { type ApiToken, api } from '../api.js'
import { Sheet } from '../components/ui.js'
import { useAppData } from '../data.js'
import { dateTime } from '../format.js'
import { useApi } from '../hooks.js'
import { useI18n } from '../i18n.js'
import { copyText } from '../phone/touch.js'
import { useSaves } from '../saves.js'

export function TokensSheet({
  boardId,
  onClose,
  onChange,
}: {
  boardId: string
  onClose: () => void
  onChange: () => void
}) {
  const { t, locale } = useI18n()
  const { boards } = useAppData()
  const tokens = useApi<ApiToken[]>('/tokens')
  const [name, setName] = useState('')
  const [scope, setScope] = useState(boardId)
  const [created, setCreated] = useState<string | undefined>(undefined)
  const [copied, setCopied] = useState(false)
  const { save, failed } = useSaves()
  const active = (tokens.data ?? []).filter((token) => !token.revokedAt)

  const create = async () => {
    if (!name.trim()) return
    const made = await save(
      'create',
      t('save.token'),
      async () => {
        const result = await api<{ token: string }>('/tokens', {
          method: 'POST',
          body: { name: name.trim(), boardId: scope || undefined },
        })
        setCreated(result.token)
      },
      { retry: false, confirms: true },
    )
    if (!made) return
    setName('')
    await tokens.reload()
    onChange()
  }

  const revoke = async (id: string) => {
    await save('revoke', t('save.revoke'), async () => {
      await api(`/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' })
      await tokens.reload()
      onChange()
    })
  }

  return (
    <Sheet title={t('tokens.title')} lede={t('tokens.lede')} onClose={onClose}>
      <div className="field-group">
        <label className="label" htmlFor="token-name">
          {t('tokens.name')}
        </label>
        <input
          id="token-name"
          className="input"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="field-group">
        <label className="label" htmlFor="token-board">
          {t('tokens.board')}
        </label>
        <select
          id="token-board"
          className="input"
          value={scope}
          onChange={(event) => setScope(event.target.value)}
        >
          <option value="">{t('tokens.anyBoard')}</option>
          {(boards?.boards ?? [])
            .filter((board) => board.canManage)
            .map((board) => (
              <option key={board.id} value={board.id}>
                {board.name}
              </option>
            ))}
        </select>
      </div>
      <div>
        <button type="button" className="button primary" disabled={!name.trim()} onClick={create}>
          {t('tokens.create')}
        </button>
        {failed('create')}
      </div>
      {created ? (
        <div className="preview token-once" role="status">
          <span>{t('tokens.once')}</span>
          <code className="token-value">{created}</code>
          <button
            type="button"
            className="button small"
            onClick={async () => {
              await copyText(created)
              setCopied(true)
            }}
          >
            {copied ? t('common.copied') : t('common.copy')}
          </button>
        </div>
      ) : null}
      <div className="list">
        {active.length === 0 ? <p className="muted pad">{t('tokens.none')}</p> : null}
        {active.map((token) => (
          <div className="row plain" key={token.id}>
            <div>
              <div className="row-title">{token.name}</div>
              <div className="row-sub">
                {boards?.boards.find((board) => board.id === token.boardId)?.name ?? t('tokens.anyBoard')} ·{' '}
                {dateTime(token.createdAt, locale)}
              </div>
            </div>
            <button type="button" className="button small" onClick={() => revoke(token.id)}>
              {t('tokens.revoke')}
            </button>
          </div>
        ))}
      </div>
      {failed('revoke')}
    </Sheet>
  )
}
