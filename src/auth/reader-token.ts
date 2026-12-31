import { type FindKey, verifySignedToken } from './signed-token.js'

export interface ReaderIssuer {
  issuer: string
  keysUrl: string
}

export interface ReaderClaims {
  email: string
}

const AGENT_SUBJECT = 'agent:'

export async function verifyReaderToken(
  token: string,
  expected: { issuer: string; audience: string; nowSeconds: number; findKey: FindKey },
): Promise<ReaderClaims | undefined> {
  const claims = await verifySignedToken(token, {
    algorithm: 'ES256',
    nowSeconds: expected.nowSeconds,
    findKey: expected.findKey,
    accepts: ({ iss, aud, sub, email }) =>
      iss === expected.issuer &&
      aud === expected.audience &&
      typeof sub === 'string' &&
      !sub.startsWith(AGENT_SUBJECT) &&
      typeof email === 'string' &&
      email.length > 0,
  })
  return claims ? { email: claims.email as string } : undefined
}
