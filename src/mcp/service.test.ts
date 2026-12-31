import { generateKeyPairSync, type KeyObject, sign } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseServiceBoards } from '../auth/service-token.js'
import { openTestDatabase } from '../db/test-database.js'
import { createBoard, defaultSettings } from '../domain/boards.js'
import { createRequest, getRequestOrThrow } from '../domain/requests.js'
import { mcpRoutes } from './routes.js'

const issuer = 'https://oidc.northwind.test/id/cluster'
const keysUrl = `${issuer}/keys`
const audience = 'https://board.northwind.test/mcp'
const reports = 'system:serviceaccount:tools:reports'
const known = generateKeyPairSync('rsa', { modulusLength: 2048 })
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 })
const curve = generateKeyPairSync('ec', { namedCurve: 'P-256' })

function tokenWith(
  claims: Record<string, unknown> = {},
  options: { kid?: string; alg?: string; key?: KeyObject } = {},
): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const content = `${part({ alg: options.alg ?? 'RS256', kid: options.kid ?? 'k1' })}.${part({
    iss: issuer,
    aud: [audience],
    sub: reports,
    exp: Math.floor(Date.now() / 1000) + 300,
    ...claims,
  })}`
  return `${content}.${sign('sha256', Buffer.from(content), options.key ?? known.privateKey).toString('base64url')}`
}

const config = {
  baseUrl: 'https://board.northwind.test/',
  services: { issuer, keysUrl, boards: parseServiceBoards(`${reports}=support|private`) },
}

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
    const { result } = (await response.json()) as {
      result?: { tools?: { name: string }[]; content?: { text: string }[]; isError?: boolean }
    }
    return {
      status: response.status,
      tools: result?.tools?.map((tool) => tool.name) ?? [],
      text: result?.content?.[0]?.text ?? '',
      isError: Boolean(result?.isError),
    }
  }
}

describe('a service that enters with its own identity', () => {
  const keys = vi.fn(async () =>
    Response.json({
      keys: [
        { ...known.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' },
        { ...curve.publicKey.export({ format: 'jwk' }), kid: 'curve', alg: 'ES256', use: 'sig' },
      ],
    }),
  )

  beforeEach(() => {
    openTestDatabase()
    keys.mockClear()
    vi.stubGlobal('fetch', keys)
    createBoard({ id: 'support', name: 'Support', prefix: 'SUP-' })
    createBoard({ id: 'finance', name: 'Finance', prefix: 'FIN-' })
    for (const [id, prefix] of [
      ['private', 'PRI-'],
      ['people', 'PEO-'],
    ] as const) {
      createBoard({
        id,
        name: id,
        prefix,
        settings: { ...defaultSettings(), access: { members: ['slack:U1'] } },
      })
    }
    for (const boardId of ['support', 'finance', 'private', 'people']) {
      createRequest({ boardId, title: `Asked on ${boardId}`, requesterId: 'slack:U2' })
    }
  })

  afterEach(() => vi.unstubAllGlobals())

  it('works on the boards of its line, a restricted one included', async () => {
    const call = board()
    for (const id of ['SUP-1', 'PRI-1']) {
      const moved = await call(tokenWith(), 'tools/call', {
        name: 'update_request_status',
        arguments: { id, stage: 'doing' },
      })
      expect(moved.isError).toBe(false)
      expect(getRequestOrThrow(id).stage).toBe('doing')
    }
    expect(keys).toHaveBeenCalledTimes(1)
  })

  it('does not reach any other board', async () => {
    const call = board()
    const run = (name: string, args: object) =>
      call(tokenWith(), 'tools/call', { name, arguments: args as Record<string, unknown> })
    expect(await run('get_request', { id: 'FIN-1' })).toMatchObject({ isError: true })
    expect(await run('get_request', { id: 'PEO-1' })).toMatchObject({
      isError: true,
      text: 'request not found: PEO-1',
    })
    expect(await run('list_requests', { board: 'finance' })).toMatchObject({ isError: true })
    const { text } = await run('list_requests', {})
    expect(text).toContain('Asked on support')
    expect(text).toContain('Asked on private')
    expect(text).not.toContain('Asked on finance')
    expect(text).not.toContain('Asked on people')
    const { tools } = await call(tokenWith(), 'tools/list')
    expect(tools).toContain('get_request')
    expect(tools).not.toContain('list_tasks')
  })

  it('is refused when the token is not for this board, not from the issuer, late or of a stranger', async () => {
    const call = board()
    const wrong = [
      tokenWith({ aud: ['https://other.northwind.test/mcp'] }),
      tokenWith({ aud: undefined }),
      tokenWith({ iss: 'https://other.northwind.test' }),
      tokenWith({ exp: Math.floor(Date.now() / 1000) - 60 }),
      tokenWith({ exp: undefined }),
      tokenWith({ sub: 'system:serviceaccount:tools:billing' }),
      tokenWith({ sub: undefined }),
      tokenWith({}, { key: stranger.privateKey }),
      tokenWith({}, { alg: 'none' }),
      tokenWith({}, { alg: 'HS256' }),
      tokenWith({}, { kid: 'k2' }),
      tokenWith({}, { kid: 'curve', key: curve.privateKey }),
    ]
    for (const token of wrong) expect((await call(token, 'tools/list')).status).toBe(401)
    expect((await call(tokenWith({ aud: audience }), 'tools/list')).status).toBe(200)
  })

  it('means nothing while no service is set', async () => {
    const call = board({ baseUrl: config.baseUrl })
    expect((await call(tokenWith(), 'tools/list')).status).toBe(401)
    expect(keys).not.toHaveBeenCalled()
  })
})

describe('the boards of each service', () => {
  it('are read from a comma list', () => {
    const boards = parseServiceBoards(' a:b = one | two , c:d=three, a:b=four,')
    expect([...boards]).toEqual([
      ['a:b', ['one', 'two', 'four']],
      ['c:d', ['three']],
    ])
    expect(parseServiceBoards(undefined).size).toBe(0)
  })

  it('stop the start when a line cannot be read', () => {
    for (const value of ['a:b', 'a:b=', '=one', 'a:b=one=two']) {
      expect(() => parseServiceBoards(value)).toThrow('SERVICE_TOKEN_BOARDS')
    }
  })
})
