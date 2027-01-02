export interface IconPath {
  d: string
  line?: number
}

export const line = (d: string, width = 2): IconPath => ({ d, line: width })
export const shape = (d: string): IconPath => ({ d })

const paths = {
  requests: [
    line('M9 4h6a5 5 0 0 1 5 5v6a5 5 0 0 1 -5 5h-6a5 5 0 0 1 -5 -5v-6a5 5 0 0 1 5 -5z'),
    line(
      'M4.2 13.4h2.9c.75 0 1.4.4 1.75 1.05l.15.3c.35.65 1 1.05 1.75 1.05h2.5c.75 0 1.4-.4 1.75-1.05l.15-.3c.35-.65 1-1.05 1.75-1.05h2.9',
    ),
  ],
  requestsOn: [
    shape(
      'M9 3h6a6 6 0 0 1 6 6v3.4h-3.7a3.6 3.6 0 0 0-3.1 1.8l-.2.35a1 1 0 0 1-.85.5h-2.3a1 1 0 0 1-.85-.5l-.2-.35a3.6 3.6 0 0 0-3.1-1.8H3V9a6 6 0 0 1 6-6z',
    ),
    shape(
      'M3 14.4h3.7c.55 0 1.05.3 1.35.75l.2.35a3 3 0 0 0 2.6 1.5h2.3a3 3 0 0 0 2.6-1.5l.2-.35c.3-.45.8-.75 1.35-.75H21V15a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z',
    ),
  ],
  boards: [
    line('M9 4h6a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5z'),
    line('M9.2 8.6v6.8M14.8 8.6v3.2'),
  ],
  boardsOn: [
    shape(
      'M9 3h6a6 6 0 0 1 6 6v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6zM8.1 8.5a1.1 1.1 0 0 1 2.2 0v7a1.1 1.1 0 0 1 -2.2 0zM13.7 8.5a1.1 1.1 0 0 1 2.2 0v3.2a1.1 1.1 0 0 1 -2.2 0z',
    ),
  ],
  initiatives: [
    line(
      'M8.8 5h6.4a4.8 4.8 0 0 1 4.8 4.8v5.4a4.8 4.8 0 0 1 -4.8 4.8h-6.4a4.8 4.8 0 0 1 -4.8 -4.8v-5.4a4.8 4.8 0 0 1 4.8 -4.8z',
    ),
    line('M4.4 10.4h15.2M8.6 3v3M15.4 3v3'),
  ],
  initiativesOn: [
    shape('M3 9.4a5.6 5.6 0 0 1 4.6-5.3V3a1 1 0 0 1 2 0v1h4.8V3a1 1 0 0 1 2 0v1.1A5.6 5.6 0 0 1 21 9.4z'),
    shape('M3 11.3h18v4.1a5.6 5.6 0 0 1-5.6 5.6H8.6A5.6 5.6 0 0 1 3 15.4z'),
  ],
  archive: [
    line('M5.4 4.2h13.2a2 2 0 0 1 2 2v1a2 2 0 0 1 -2 2h-13.2a2 2 0 0 1 -2 -2v-1a2 2 0 0 1 2 -2z'),
    line('M5.2 9.4v6a4.4 4.4 0 0 0 4.4 4.4h4.8a4.4 4.4 0 0 0 4.4-4.4v-6M10 13.3h4'),
  ],
  archiveOn: [
    shape(
      'M4.8 3.2h14.4a2.4 2.4 0 0 1 2.4 2.4v0.6a2.4 2.4 0 0 1 -2.4 2.4h-14.4a2.4 2.4 0 0 1 -2.4 -2.4v-0.6a2.4 2.4 0 0 1 2.4 -2.4z',
    ),
    shape(
      'M4.2 10.4h15.6v5a5.4 5.4 0 0 1-5.4 5.4H9.6a5.4 5.4 0 0 1-5.4-5.4zM9.9 12.7h4.2a1 1 0 0 1 0 2h-4.2a1 1 0 0 1 0 -2z',
    ),
  ],
  search: [line('M10.9 4a6.9 6.9 0 1 0 0 13.8a6.9 6.9 0 0 0 0-13.8z'), line('M16.2 16.2l4 4', 2.4)],
  new: [line('M12 4.6v14.8M4.6 12h14.8', 2.3)],
}

export type BarIconName = keyof typeof paths

function pathText({ d, line: width }: IconPath): string {
  const paint = width
    ? `fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`
    : 'fill="currentColor" fill-rule="evenodd"'
  return `<path d="${d}" ${paint}/>`
}

export function barIconText(name: BarIconName): string {
  return `<svg viewBox="0 0 24 24" fill="none">${paths[name].map(pathText).join('')}</svg>`
}

export const beside = '1 1 22 22'

export function Drawing({ shapes, size, viewBox }: { shapes: IconPath[]; size: number; viewBox: string }) {
  return (
    <svg className="icon" width={size} height={size} viewBox={viewBox} fill="none" aria-hidden="true">
      {shapes.map(({ d, line: width }) =>
        width ? (
          <path
            key={d}
            d={d}
            stroke="currentColor"
            strokeWidth={width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path key={d} d={d} fill="currentColor" fillRule="evenodd" />
        ),
      )}
    </svg>
  )
}

export function BarIcon({ name, size }: { name: BarIconName; size?: number }) {
  return <Drawing shapes={paths[name]} size={size ?? 24} viewBox={size ? beside : '0 0 24 24'} />
}
