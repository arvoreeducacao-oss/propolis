import { useI18n } from '../i18n.js'
import { Icon } from './icons.js'

export function SaveError({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const { t } = useI18n()
  return (
    <div className="save-error" role="alert">
      <Icon name="warning" size={18} />
      <span>{text}</span>
      {onRetry ? (
        <button type="button" className="button small" onClick={onRetry}>
          {t('common.tryAgain')}
        </button>
      ) : null}
    </div>
  )
}
