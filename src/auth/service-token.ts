import { type FindKey, verifySignedToken } from './signed-token.js'

export interface ServiceIssuer {
  issuer: string
  keysUrl: string
  boards: Map<string, string[]>
}

export function parseServiceBoards(value: string | undefined): Map<string, string[]> {
  const boards = new Map<string, string[]>()
  for (const entry of (value ?? '').split(',')) {
    if (!entry.trim()) continue
    const [subject = '', list = '', ...rest] = entry.split('=').map((part) => part.trim())
    const ids = list
      .split('|')
      .map((id) => id.trim())
      .filter(Boolean)
    if (!subject || ids.length === 0 || rest.length > 0) {
      throw new Error('SERVICE_TOKEN_BOARDS takes a comma list of <subject>=<board>|<board>')
    }
    boards.set(subject, [...(boards.get(subject) ?? []), ...ids])
  }
  return boards
}

export async function verifyServiceToken(
  token: string,
  expected: Pick<ServiceIssuer, 'issuer' | 'boards'> & {
    audience: string
    nowSeconds: number
    findKey: FindKey
  },
): Promise<{ subject: string; boardIds: string[] } | undefined> {
  const claims = await verifySignedToken(token, {
    algorithm: 'RS256',
    nowSeconds: expected.nowSeconds,
    findKey: expected.findKey,
    accepts: ({ iss, aud, sub }) =>
      iss === expected.issuer &&
      [aud].flat().includes(expected.audience) &&
      typeof sub === 'string' &&
      expected.boards.has(sub),
  })
  if (!claims) return undefined
  const subject = claims.sub as string
  return { subject, boardIds: expected.boards.get(subject) ?? [] }
}
