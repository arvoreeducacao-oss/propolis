import { createPublicKey, type JsonWebKey, verify } from 'node:crypto'

export interface ReaderIssuer {
  issuer: string
  keysUrl: string
}

export interface ReaderClaims {
  email: string
}

type SigningKey = JsonWebKey & { kid?: string }
type FindKey = (kid: string) => Promise<SigningKey | undefined>

const CLOCK_SKEW_SECONDS = 30
const KEYS_KEPT_MS = 10 * 60_000
const KEYS_RETRY_MS = 30_000
const KEYS_TIMEOUT_MS = 5_000
const MAX_TOKEN_CHARS = 8_192
const AGENT_SUBJECT = 'agent:'

function decode(segment: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'))
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

function signed(key: SigningKey, content: string, signature: string): boolean {
  try {
    return verify(
      'sha256',
      Buffer.from(content),
      { key: createPublicKey({ key, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    )
  } catch {
    return false
  }
}

export async function verifyReaderToken(
  token: string,
  expected: { issuer: string; audience: string; nowSeconds: number; findKey: FindKey },
): Promise<ReaderClaims | undefined> {
  const parts = token.split('.')
  if (token.length > MAX_TOKEN_CHARS || parts.length !== 3) return undefined
  const [headerPart, payloadPart, signaturePart] = parts as [string, string, string]
  const header = decode(headerPart)
  const claims = decode(payloadPart)
  if (header?.alg !== 'ES256' || typeof header.kid !== 'string' || !claims) return undefined
  if (claims.iss !== expected.issuer || claims.aud !== expected.audience) return undefined
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_SECONDS < expected.nowSeconds) {
    return undefined
  }
  if (typeof claims.sub !== 'string' || claims.sub.startsWith(AGENT_SUBJECT)) return undefined
  if (typeof claims.email !== 'string' || claims.email.length === 0) return undefined
  const key = await expected.findKey(header.kid)
  if (key?.kty !== 'EC' || key.crv !== 'P-256') return undefined
  return signed(key, `${headerPart}.${payloadPart}`, signaturePart) ? { email: claims.email } : undefined
}

export function readerKeys(
  url: string,
  request: typeof fetch = fetch,
  now: () => number = Date.now,
): FindKey {
  let keys: SigningKey[] = []
  let askedAt = Number.NEGATIVE_INFINITY
  return async (kid) => {
    const known = keys.find((key) => key.kid === kid)
    const age = now() - askedAt
    if (age < (known ? KEYS_KEPT_MS : KEYS_RETRY_MS)) return known
    askedAt = now()
    try {
      const response = await request(url, { signal: AbortSignal.timeout(KEYS_TIMEOUT_MS) })
      const body = (await response.json()) as { keys?: SigningKey[] }
      if (response.ok && Array.isArray(body.keys)) keys = body.keys
    } catch {
      console.error('the reader keys could not be read')
    }
    return keys.find((key) => key.kid === kid)
  }
}
