import { useEffect } from 'react'
import { BarIcon, barIconText } from '../components/bar-icons.js'
import { useAppData } from '../data.js'
import { useI18n } from '../i18n.js'
import { useRouter } from '../router.js'
import { type AppBar, appDrawsBar, useAppBar } from './app-bar.js'
import type { Create } from './create.js'
import { GlassBar } from './glass-bar.js'
import { useKeyboardMark } from './keyboard.js'
import { lastBoard } from './last-board.js'
import { boardToOpen, type Place, type PlaceId, placeAt, placesFor } from './places.js'
import { feel } from './touch.js'

const NEW = 'new'

interface TabBarProps {
  places: readonly Place[]
  active: PlaceId
  waiting?: number
  pathOf?: (place: Place) => string
  create: Create
  onPlace: (place: Place) => void
}

export function TabBar(props: TabBarProps) {
  return appDrawsBar() ? <AppTabBar {...props} /> : <PageTabBar {...props} />
}

function AppTabBar({ places, active, waiting, create, onPlace }: TabBarProps) {
  const { t } = useI18n()
  const bar: AppBar = {
    items: places.map(({ id, label }) => ({
      id,
      label: t(label),
      icon: barIconText(id),
      iconOn: barIconText(`${id}On`),
      badge: id === 'requests' ? waiting : undefined,
    })),
    active,
    action: { id: NEW, label: create.label, icon: barIconText('new') },
  }
  useAppBar({
    bar,
    choose: (id) => {
      const place = places.find((candidate) => candidate.id === id)
      if (place) onPlace(place)
      else if (id === NEW) create.run()
    },
  })
  return null
}

function PageTabBar({ places, active, waiting, pathOf, create, onPlace }: TabBarProps) {
  const { t } = useI18n()
  useKeyboardMark(true)
  return (
    <>
      <div className="glass-veil" aria-hidden="true" />
      <GlassBar
        label={t('nav.main')}
        active={active}
        items={places.map((place) => ({
          id: place.id,
          label: t(place.label),
          to: pathOf?.(place) ?? place.path,
          badge: place.id === 'requests' ? waiting : undefined,
          icon: (on) => <BarIcon name={on ? `${place.id}On` : place.id} />,
        }))}
        onStep={() => feel('pick')}
        onPick={(id, dragged) => {
          if (!dragged) feel(id === active ? 'tap' : 'pick')
          const place = places.find((candidate) => candidate.id === id)
          if (place) onPlace(place)
        }}
        action={{ label: create.label, icon: <BarIcon name="new" />, onPick: create.run }}
      />
    </>
  )
}

const visited = new Map<PlaceId, string>()

function toTheTop(): boolean {
  const list = document.querySelector('.main :is(.pager-page:not([inert]), .page, .board-scroll)')
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  list?.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
  return list !== null
}

export function PhoneTabBar({ create }: { create: Create | undefined }) {
  const { t } = useI18n()
  const { path, navigate } = useRouter()
  const { boards } = useAppData()
  const here = placeAt(path)

  useEffect(() => {
    if (here) visited.set(here, path)
  }, [here, path])

  if (!here) return null
  const places = placesFor(boards?.boards)
  const active = places.some((place) => place.id === here) ? here : 'requests'
  const pathOf = (place: Place) => {
    if (place.id !== 'boards') return visited.get(place.id) ?? place.path
    const board = boardToOpen(boards?.boards ?? [], lastBoard())
    return board ? `/b/${encodeURIComponent(board.id)}` : place.path
  }
  return (
    <TabBar
      places={places}
      active={active}
      waiting={boards?.mine}
      pathOf={pathOf}
      create={create ?? { label: t('nav.new'), run: () => navigate('/new') }}
      onPlace={(place) => {
        if (place.id !== here) navigate(pathOf(place), { returning: true })
        else if (!toTheTop()) navigate(place.path, { replace: true })
      }}
    />
  )
}
