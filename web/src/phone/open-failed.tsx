import { EmptyState } from '../components/ui.js'
import { useI18n } from '../i18n.js'
import { useRouter } from '../router.js'
import { placeAt, places } from './places.js'
import { TabBar } from './tab-bar.js'

export function OpenFailed({ trying, onRetry }: { trying: boolean; onRetry: () => void }) {
  const { t } = useI18n()
  const { path, navigate } = useRouter()
  const goTo = (to: string) => {
    navigate(to, { replace: true })
    onRetry()
  }
  return (
    <div className="open-failed">
      <div role="alert">
        <EmptyState
          icon="warning"
          title={t('open.failed')}
          actions={
            <button type="button" className="button" disabled={trying} onClick={onRetry}>
              {t('common.tryAgain')}
            </button>
          }
        />
      </div>
      <TabBar
        places={places}
        active={placeAt(path) ?? 'requests'}
        create={{ label: t('nav.new'), run: () => goTo('/new') }}
        onPlace={(place) => goTo(place.path)}
      />
    </div>
  )
}
