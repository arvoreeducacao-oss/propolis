function bringIntoView(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'center' })
}

export function Issues({ issues }: { issues: string[] }) {
  if (issues.length === 0) return null
  return (
    <div className="error" role="alert" ref={bringIntoView}>
      {issues.map((issue) => (
        <div key={issue}>{issue}</div>
      ))}
    </div>
  )
}
