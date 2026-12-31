import { createPublicKey, type JsonWebKey, verify } from 'node:crypto'

export type SigningKey = JsonWebKey & { kid?: string }
export type FindKey = (kid: string) => Promise<SigningKey | undefined>
export type Claims = Record<string, unknown>
type Algorithm = 'ES256' | 'RS256'

const CLOCK_SKEW_SECONDS = 30
const KEYS_KEPT_MS = 10 * 60_000
const KEYS_RETRY_MS = 30_000
const KEYS_TIMEOUT_MS = 5_000
const MAX_TOKEN_CHARS = 8_192

function decode(segment: string): Claims | undefined {
  try {
    const value: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Claims) : undefined
  } catch {
    return undefined
  }
}

function fits(key: SigningKey, algorithm: Algorithm): boolean {
  return algorithm === 'ES256' ? key.kty === 'EC' && key.crv === 'P-256' : key.kty === 'RSA'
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

export async function verifySignedToken(
  token: string,
  expected: {
    algorithm: Algorithm
    nowSeconds: number
    findKey: FindKey
    accepts: (claims: Claims) => boolean
  },
): Promise<Claims | undefined> {
  const parts = token.split('.')
  if (token.length > MAX_TOKEN_CHARS || parts.length !== 3) return undefined
  const [headerPart, payloadPart, signaturePart] = parts as [string, string, string]
  const header = decode(headerPart)
  const claims = decode(payloadPart)
  if (header?.alg !== expected.algorithm || typeof header.kid !== 'string' || !claims) return undefined
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_SECONDS < expected.nowSeconds) {
    return undefined
  }
  if (!expected.accepts(claims)) return undefined
  const key = await expected.findKey(header.kid)
  if (!key || !fits(key, expected.algorithm)) return undefined
  return signed(key, `${headerPart}.${payloadPart}`, signaturePart) ? claims : undefined
}

export function publishedKeys(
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
      console.error(`the token keys of ${new URL(url).host} could not be read`)
    }
    return keys.find((key) => key.kid === kid)
  }
}
