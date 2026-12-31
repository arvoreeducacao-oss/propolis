import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SESSION_COOKIE } from '../../src/auth/session.js'
import { loadConfig } from '../../src/config.js'
import { openDatabase, setDatabase } from '../../src/db/database.js'
import { addMessage, getRequestOrThrow } from '../../src/domain/requests.js'
import type { RequestEvent } from '../../src/domain/types.js'
import { createApp } from '../../src/server/app.js'
import { answerAsAgent } from './agent.js'
import { MENU_REQUEST } from './data.js'
import { type Demo, startDemo } from './server.js'

const page = { headers: { accept: 'text/html' }, redirect: 'manual' } as const

let demo: Demo | undefined

afterEach(async () => {
  await demo?.stop()
  demo = undefined
})

describe('where the demo refuses to start', () => {
  const refused: [string, Record<string, string>][] = [
    ['production', { NODE_ENV: 'production' }],
    ['production, written in another way', { NODE_ENV: ' Production ' }],
    ['a PostgreSQL database', { DATABASE_URL: 'postgres://propolis@localhost:5432/propolis' }],
    ['a data folder of a real board', { DATA_DIR: 'data' }],
  ]

  it.each(refused)('%s', async (_where, env) => {
    await expect(startDemo({ PORT: '0', ...env })).rejects.toThrow('does not start')
  })

  it('leaves the command with an error, before it creates or opens anything', () => {
    const temporary = mkdtempSync(join(tmpdir(), 'propolis-refusal-'))
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'examples/demo/main.ts'], {
      env: { PATH: process.env.PATH, TMPDIR: temporary, PORT: '0', NODE_ENV: 'production' },
      encoding: 'utf8',
      timeout: 20_000,
    })
    const left = readdirSync(temporary).filter((name) => name.startsWith('propolis-demo-'))
    rmSync(temporary, { recursive: true, force: true })

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('NODE_ENV=production')
    expect(result.stdout).not.toContain('http://')
    expect(left).toEqual([])
  }, 30_000)
})

describe('the demo', () => {
  it('answers only on this machine, with its own database, and deletes it at the end', async () => {
    demo = await startDemo({ PORT: '0' })
    expect(demo.address.address).toBe('127.0.0.1')
    expect(demo.folder.startsWith(tmpdir())).toBe(true)
    expect(existsSync(join(demo.folder, 'propolis.sqlite'))).toBe(true)

    const { folder } = demo
    await demo.stop()
    demo = undefined
    expect(existsSync(folder)).toBe(false)
  })

  it('opens the boards without a sign-in', async () => {
    demo = await startDemo({ PORT: '0' })
    const url = `http://127.0.0.1:${demo.address.port}`
    const first = await fetch(url, page)
    const cookie = first.headers.get('set-cookie')?.split(';')[0] ?? ''
    expect(cookie).toContain(SESSION_COOKIE)

    const boards = await fetch(`${url}/api/boards`, { headers: { cookie } })
    expect(boards.status).toBe(200)
    expect(JSON.stringify(await boards.json())).toContain('Repairs')
  })
})

describe('the agent of the demo', () => {
  it('resolves only the request that was waiting for the yes', async () => {
    demo = await startDemo({ PORT: '0' })
    const decided = (id: string) =>
      answerAsAgent({
        name: 'request.approval_decided',
        request: getRequestOrThrow(id),
        activity: { data: { decision: 'approved' } },
      } as unknown as RequestEvent)

    decided('REQ-145')
    expect(getRequestOrThrow('REQ-145').stage).toBe('investigating')
    decided(MENU_REQUEST)
    expect(getRequestOrThrow(MENU_REQUEST).stage).toBe('done')
  })

  it('leaves no answer waiting after the demo stops', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const running = await startDemo({ PORT: '0' })
      addMessage({ requestId: 'REQ-145', text: 'Any news?', voice: 'requester', origin: 'slack' })
      await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0))
      await running.stop()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the real server', () => {
  it('still asks for a sign-in', async () => {
    const database = openDatabase(':memory:')
    setDatabase(database)
    const app = createApp(loadConfig())

    expect((await app.request('/', page)).headers.get('set-cookie')).toBeNull()
    expect((await app.request('/api/boards')).status).toBe(401)
    database.close()
  })

  it('never loads the demo', () => {
    const sources = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((name) =>
      name.endsWith('.ts'),
    )
    expect(sources.length).toBeGreaterThan(0)
    expect(
      sources.filter((name) => readFileSync(join('src', name), 'utf8').includes('examples/demo')),
    ).toEqual([])
  })
})
