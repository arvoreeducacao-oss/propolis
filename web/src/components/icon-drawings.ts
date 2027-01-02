import { type IconPath, line, shape } from './bar-icons.js'

const ringPath = (x: number, y: number, r: number) =>
  `M${x} ${y - r}a${r} ${r} 0 1 0 0 ${2 * r}a${r} ${r} 0 0 0 0-${2 * r}z`
const ring = (x: number, y: number, r: number) => line(ringPath(x, y, r))
const dot = (x: number, y: number, r = 1.15) => shape(ringPath(x, y, r))
const box = (x: number, y: number, width: number, height: number, r: number) => {
  const across = width - 2 * r
  const down = height - 2 * r
  return line(
    `M${x + r} ${y}h${across}a${r} ${r} 0 0 1 ${r} ${r}v${down}a${r} ${r} 0 0 1-${r} ${r}h-${across}a${r} ${r} 0 0 1-${r}-${r}v-${down}a${r} ${r} 0 0 1 ${r}-${r}z`,
  )
}
const disc = ring(12, 12, 8.2)
const nut = line(
  'M10.1 4.3a3.8 3.8 0 0 1 3.8 0l4 2.3a3.8 3.8 0 0 1 1.9 3.3v4.2a3.8 3.8 0 0 1-1.9 3.3l-4 2.3a3.8 3.8 0 0 1-3.8 0l-4-2.3a3.8 3.8 0 0 1-1.9-3.3V9.9a3.8 3.8 0 0 1 1.9-3.3z',
)
const sheet = line(
  'M13.2 3.8H9.4A4.4 4.4 0 0 0 5 8.2v7.6a4.4 4.4 0 0 0 4.4 4.4h5.2a4.4 4.4 0 0 0 4.4-4.4V9.6z',
)
const fold = line('M13.2 4v2.8A2.8 2.8 0 0 0 16 9.6h2.8')
const check = line('M8.6 12.3l2.4 2.4 4.5-4.9')
const bubble = line('M12 3.8a8.2 8.2 0 1 1-3.9 15.4l-3.2.9a.8.8 0 0 1-1-1l.9-3.2A8.2 8.2 0 0 1 12 3.8z')
const grid = box(4, 4.6, 16, 14.8, 4.2)
const plug: IconPath[] = [
  line('M6.4 8.8a1 1 0 0 1 1-1h9.2a1 1 0 0 1 1 1v1.6a5.6 5.6 0 0 1-11.2 0z'),
  line('M9.2 3.8v4M14.8 3.8v4M12 16v4.2'),
]
const bell = line(
  'M12 3.8a5.8 5.8 0 0 0-5.8 5.8v2.5c0 .7-.2 1.3-.6 1.9l-.7 1.1a1 1 0 0 0 .8 1.5h12.6a1 1 0 0 0 .8-1.5l-.7-1.1a3.5 3.5 0 0 1-.6-1.9V9.6A5.8 5.8 0 0 0 12 3.8zM10 19.9a3.6 3.6 0 0 0 4 0',
)
const backwards = line('M4.6 12a7.4 7.4 0 1 0 2.2-5.2L4.6 9M4.4 4.6V9h4.4')
const globe: IconPath[] = [
  disc,
  line('M4 12h16M12 3.8c2.3 2.3 3.4 5 3.4 8.2s-1.1 5.9-3.4 8.2c-2.3-2.3-3.4-5-3.4-8.2s1.1-5.9 3.4-8.2z'),
]
const clipboard: [IconPath, IconPath] = [
  line(
    'M8.4 5.6H8A3.4 3.4 0 0 0 4.6 9v7.6A3.4 3.4 0 0 0 8 20h8a3.4 3.4 0 0 0 3.4-3.4V9A3.4 3.4 0 0 0 16 5.6h-.4',
  ),
  box(8.4, 3.8, 7.2, 3.8, 1.6),
]

export const drawings = {
  user: [ring(12, 8, 4), line('M4.9 20c.6-3.5 3.5-5.8 7.1-5.8s6.5 2.3 7.1 5.8')],
  calendar: [box(4, 5.2, 16, 14.8, 4.2), line('M4.2 10.2h15.6M8.4 3.6v3M15.6 3.6v3')],
  gear: [nut, ring(12, 12, 2.7)],
  rows: [grid, line('M4 12h16')],
  chat: [bubble],
  'check-circle': [disc, check],
  copy: [
    box(8.8, 8.8, 11.2, 11.2, 3.8),
    line('M5.5 15A3 3 0 0 1 4 12.4V7.8A3.8 3.8 0 0 1 7.8 4h4.6A3 3 0 0 1 15 5.5'),
  ],
  file: [sheet, fold, line('M9 13.2h6M9 16.4h3.4')],
  paperclip: [
    line(
      'M19.4 11.4l-7.5 7.5a4.6 4.6 0 0 1-6.5-6.5l7.7-7.7a3.1 3.1 0 0 1 4.4 4.4l-7.6 7.6a1.55 1.55 0 0 1-2.2-2.2l7-7',
    ),
  ],
  pr: [
    ring(7, 6.4, 2.4),
    ring(7, 17.6, 2.4),
    ring(17, 17.6, 2.4),
    line('M7 8.8v6.4M17 15.2V10a3.6 3.6 0 0 0-3.6-3.6h-1.6M14.2 4l-2.4 2.4 2.4 2.4'),
  ],
  plug: plug,
  clock: [disc, line('M12 7.6v4.6l3 1.8')],
  clipboard: clipboard,
  hexagon: [nut],
  'paper-plane': [
    line(
      'M19.9 5.3l-4.6 13.5a1 1 0 0 1-1.8.2l-3-5.5-5.5-3a1 1 0 0 1 .2-1.8l13.5-4.6a.95.95 0 0 1 1.2 1.2zM10.5 13.5l3.3-3.3',
    ),
  ],
  'user-circle': [disc, ring(12, 10, 2.5), line('M7.2 18.4c.9-1.9 2.7-3 4.8-3s3.9 1.1 4.8 3')],
  lock: [box(5, 10.2, 14, 9.8, 3.8), line('M8.2 10.2V7.8a3.8 3.8 0 0 1 7.6 0v2.4')],
  alarm: [ring(12, 13, 7), line('M12 9.4V13l2.4 1.5M4 6.6l2.6-2.4M20 6.6l-2.6-2.4')],
  bell: [bell],
  hourglass: [
    line(
      'M7 4h10M7 20h10M8 4v2.4a4.4 4.4 0 0 0 1.9 3.6l4.2 3a4.4 4.4 0 0 1 1.9 3.6V20M16 4v2.4a4.4 4.4 0 0 1-1.9 3.6l-4.2 3A4.4 4.4 0 0 0 8 16.6V20',
    ),
  ],
  question: [disc, line('M9.8 9.8a2.3 2.3 0 1 1 3.4 2c-.8.4-1.2.8-1.2 1.5'), dot(12, 16.2, 1.1)],
  trash: [
    line('M4.4 7h15.2M9 7V6a2.2 2.2 0 0 1 2.2-2.2h1.6A2.2 2.2 0 0 1 15 6v1'),
    line('M6 7l.62 9.1a4.4 4.4 0 0 0 4.39 4.1h1.98a4.4 4.4 0 0 0 4.39-4.1L18 7'),
  ],
  sun: [
    ring(12, 12, 3.8),
    line(
      'M12 3.6v1.2M12 19.2v1.2M3.6 12h1.2M19.2 12h1.2M6.1 6.1l.8.8M17.1 17.1l.8.8M17.9 6.1l-.8.8M6.9 17.1l-.8.8',
    ),
  ],
  moon: [line('M19.8 13.6A8.2 8.2 0 1 1 10.4 4.2a6.6 6.6 0 0 0 9.4 9.4z')],
  monitor: [box(3.8, 4.4, 16.4, 11.6, 3.8), line('M12 16v3.8M8.6 19.8h6.8')],
  smiley: [disc, line('M8.8 13.9a3.9 3.9 0 0 0 6.4 0'), dot(9.3, 9.9), dot(14.7, 9.9)],
  sparkle: [
    line(
      'M12 3.8c.7 4.9 3.3 7.5 8.2 8.2-4.9.7-7.5 3.3-8.2 8.2-.7-4.9-3.3-7.5-8.2-8.2 4.9-.7 7.5-3.3 8.2-8.2z',
    ),
  ],
  link: [line('M10 7.6H8.2a4.4 4.4 0 0 0 0 8.8H10M14 7.6h1.8a4.4 4.4 0 0 1 0 8.8H14M9 12h6')],
  globe: globe,
  image: [
    line('M9 4h6a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5z'),
    line('M4.6 16.6l2.9-2.7a2.4 2.4 0 0 1 3.3 0l1.2 1.1 1.6-1.5a2.4 2.4 0 0 1 3.3 0l2.6 2.5'),
    shape('M9.3 7.8a1.5 1.5 0 1 0 0 3a1.5 1.5 0 0 0 0-3z'),
  ],
  'sign-out': [
    line(
      'M10.2 4.4H8.6a4.2 4.2 0 0 0-4.2 4.2v6.8a4.2 4.2 0 0 0 4.2 4.2h1.6M10.4 12h9.4M16 7.8l4.2 4.2-4.2 4.2',
    ),
  ],
  sliders: [line('M8 4v3.6M8 12.8V20M16 4v7.2M16 16.4V20'), ring(8, 10.2, 2.6), ring(16, 13.8, 2.6)],
  undo: [backwards],
  flag: [
    line(
      'M5.4 20.4V4.8M5.4 5.4c1.5-.9 3-1.2 4.7-1 2.7.3 4.4 1.9 8.5.9v8.1c-4.1 1-5.8-.6-8.5-.9-1.7-.2-3.2.1-4.7 1',
    ),
  ],
  warning: [
    line(
      'M10.2 5.2a2.1 2.1 0 0 1 3.6 0l5.9 10.5a2.1 2.1 0 0 1-1.8 3.1H6.1a2.1 2.1 0 0 1-1.8-3.1zM12 9.4v3.2',
    ),
    dot(12, 15.6, 1.1),
  ],
  list: [line('M4 7h16M4 12h16M4 17h16')],
  text: [line('M5.2 7.8V7a2.2 2.2 0 0 1 2.2-2.2h9.2A2.2 2.2 0 0 1 18.8 7v.8M12 4.8v14.4M9.4 19.2h5.2')],
  at: [ring(12, 12, 3.3), line('M15.3 8.7v4.5a2.45 2.45 0 0 0 4.9 0V12a8.2 8.2 0 1 0-3.3 6.6')],
} satisfies Record<string, IconPath[]>
