import { generateKeyPairSync, type KeyObject, sign } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { publishedKeys } from '../auth/signed-token.js'
import { openTestDatabase } from '../db/test-database.js'
import { createBoard } from '../domain/boards.js'
import { listPeople, upsertEmailPerson } from '../domain/people.js'
import { createRequest } from '../domain/requests.js'
import { mcpRoutes } from './routes.js'

const keysUrl = 'http://keys.northwind.test/jwks.json'
const issuer = 'https://chat.northwind.test/org'
const known = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const stranger = generateKeyPairSync('ec', { namedCurve: 'P-256' })

function published(kid: string, key: KeyObject) {
  return { ...key.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' }
}

function tokenWith(
  claims: Record<string, unknown> = {},
  options: { kid?: string; alg?: string; key?: KeyObject } = {},
): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const content = `${part({ alg: options.alg ?? 'ES256', typ: 'JWT', kid: options.kid ?? 'k1' })}.${part({
    iss: issuer,
    aud: 'https://board.northwind.test/mcp',
    sub: 'person-7',
    email: 'Rowan@northwind.test',
    exp: Math.floor(Date.now() / 1000) + 300,
    ...claims,
  })}`
  const signature = sign('sha256', Buffer.from(content), {
    key: options.key ?? known.privateKey,
    dsaEncoding: 'ieee-p1363',
  })
  return `${content}.${signature.toString('base64url')}`
}

const config = { baseUrl: 'https://board.northwind.test/', readers: { issuer, keysUrl } }

function board(settings: object = config) {
  const app = mcpRoutes(settings as never)
  return async (token: string, method: string, params: Record<string, unknown> = {}) => {
    const response = await app.request('/', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
    const body = (await response.json()) as {
      result?: {
        tools?: { name: string; annotations?: { readOnlyHint?: boolean } }[]
        content?: { text: string }[]
        isError?: boolean
      }
      error?: { message: string }
    }
    return { status: response.status, ...body }
  }
}

describe('a token that reads for a person', () => {
  const keys = vi.fn(async () => Response.json({ keys: [published('k1', known.publicKey)] }))

  beforeEach(() => {
    openTestDatabase()
    keys.mockClear()
    vi.stubGlobal('fetch', keys)
    const rowan = upsertEmailPerson({ email: 'rowan@northwind.test', name: 'Rowan Ito' })
    createBoard({ id: 'it', name: 'IT', prefix: 'IT-' })
    createRequest({ boardId: 'it', title: 'Broken printer', requesterId: rowan.id })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('sees only the tools that read, and runs them', async () => {
    const call = board()
    const { result } = await call(tokenWith(), 'tools/list')
    const tools = result?.tools ?? []
    expect(tools.map((item) => item.name)).toEqual(expect.arrayContaining(['list_requests', 'list_tasks']))
    expect(tools.every((item) => item.annotations?.readOnlyHint === true)).toBe(true)
    const listed = await call(tokenWith(), 'tools/call', {
      name: 'list_requests',
      arguments: { board: 'it' },
    })
    expect(listed.result?.content?.[0]?.text).toContain('Broken printer')
    expect(keys).toHaveBeenCalledTimes(1)
  })

  it('cannot run a tool that changes something', async () => {
    const call = board()
    const refused = await call(tokenWith(), 'tools/call', {
      name: 'close_request',
      arguments: { id: 'IT-1' },
    })
    expect(Boolean(refused.error ?? refused.result?.isError)).toBe(true)
    const listed = await call(tokenWith(), 'tools/call', { name: 'list_requests', arguments: { open: true } })
    expect(listed.result?.content?.[0]?.text).toContain('Broken printer')
  })

  it('is refused when it is not for this board, not from the issuer, late, of an agent or of nobody here', async () => {
    const call = board()
    const wrong = [
      tokenWith({ aud: 'https://other.northwind.test/mcp' }),
      tokenWith({ aud: ['https://board.northwind.test/mcp'] }),
      tokenWith({ iss: 'https://other.northwind.test/org' }),
      tokenWith({ exp: Math.floor(Date.now() / 1000) - 60 }),
      tokenWith({ exp: undefined }),
      tokenWith({ sub: 'agent:helper' }),
      tokenWith({ email: undefined }),
      tokenWith({ email: 'nobody@northwind.test' }),
      tokenWith({}, { key: stranger.privateKey }),
      tokenWith({}, { alg: 'none' }),
      tokenWith({}, { kid: 'k2' }),
      `${tokenWith()}x.y`,
    ]
    for (const token of wrong) expect((await call(token, 'tools/list')).status).toBe(401)
    expect(listPeople()).toHaveLength(1)
  })

  it('means nothing while no issuer is set', async () => {
    const call = board({ baseUrl: config.baseUrl })
    expect((await call(tokenWith(), 'tools/list')).status).toBe(401)
    expect(keys).not.toHaveBeenCalled()
  })
})

describe('the keys of the issuer', () => {
  it('are kept, asked again for a new one and survive an outage', async () => {
    let clock = 0
    let down = false
    const kids = ['k1']
    const request = vi.fn(async () => {
      if (down) throw new Error('down')
      return Response.json({ keys: kids.map((kid) => published(kid, known.publicKey)) })
    })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const find = publishedKeys(keysUrl, request, () => clock)
    expect((await find('k1'))?.kid).toBe('k1')
    expect((await find('k1'))?.kid).toBe('k1')
    expect(await find('k2')).toBeUndefined()
    expect(request).toHaveBeenCalledTimes(1)
    kids.push('k2')
    clock += 31_000
    expect((await find('k2'))?.kid).toBe('k2')
    expect(request).toHaveBeenCalledTimes(2)
    down = true
    clock += 11 * 60_000
    expect((await find('k1'))?.kid).toBe('k1')
    expect(request).toHaveBeenCalledTimes(3)
    vi.restoreAllMocks()
  })

  it('that have an unreadable address find no key, without an error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await publishedKeys('not an address')('k1')).toBeUndefined()
    vi.restoreAllMocks()
  })
})
