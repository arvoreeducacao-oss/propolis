const KEY = 'propolis-board'

export function lastBoard(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined
  } catch {
    return undefined
  }
}

export function rememberBoard(id: string): void {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    return
  }
}
