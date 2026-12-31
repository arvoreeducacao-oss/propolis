import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { currentPerson } from '../../src/auth/session.js'
import { startSession } from '../../src/auth/sign-in.js'
import type { Config } from '../../src/config.js'
import { openDatabase, setDatabase } from '../../src/db/database.js'
import { onRequestEvent } from '../../src/domain/events.js'
import { createApp } from '../../src/server/app.js'
import { answerAsAgent } from './agent.js'
import { seedBoards, seedInitiative, seedMenuRequest, seedPeople, seedRequests } from './data.js'
import { demoRefusal } from './guard.js'

const LOCAL_ONLY = '127.0.0.1'
const ANSWER_AFTER_MS = 2500

export interface Demo {
  address: AddressInfo
  folder: string
  stop(): Promise<void>
}

export async function startDemo(env: NodeJS.ProcessEnv): Promise<Demo> {
  const refusal = demoRefusal(env)
  if (refusal) throw new Error(refusal)

  const port = Number(env.PORT ?? 3000)
  const folder = mkdtempSync(join(tmpdir(), 'propolis-demo-'))
  const database = openDatabase(join(folder, 'propolis.sqlite'))
  setDatabase(database)

  const now = Date.now()
  const team = seedPeople()
  seedBoards(team)
  seedRequests(team, now)
  seedMenuRequest(team, now)
  seedInitiative(team, now)

  const config: Config = {
    port,
    dataDir: folder,
    baseUrl: `http://localhost:${port}`,
    sessionSecret: randomBytes(32).toString('hex'),
    slack: {},
  }
  const demo = new Hono()
  demo.use('*', async (c, next) => {
    if (c.req.method === 'GET' && c.req.header('accept')?.includes('text/html') && !currentPerson(c)) {
      startSession(c, team.sam, false)
      return c.redirect(c.req.path)
    }
    await next()
  })
  demo.route('/', createApp(config))

  const answers = new Set<NodeJS.Timeout>()
  const stopListening = onRequestEvent((event) => {
    const answer = setTimeout(() => {
      answers.delete(answer)
      answerAsAgent(event)
    }, ANSWER_AFTER_MS)
    answers.add(answer)
  })

  let server: ReturnType<typeof serve> | undefined
  const stop = async () => {
    stopListening()
    await new Promise<void>((resolve) => {
      if (!server?.listening) return resolve()
      server.close(() => resolve())
      if ('closeAllConnections' in server) server.closeAllConnections()
    })
    for (const answer of answers) clearTimeout(answer)
    database.close()
    rmSync(folder, { recursive: true, force: true })
  }
  try {
    const address = await new Promise<AddressInfo>((resolve, reject) => {
      server = serve({ fetch: demo.fetch, port, hostname: LOCAL_ONLY }, resolve)
      server.once('error', reject)
    })
    return { address, folder, stop }
  } catch (error) {
    await stop()
    throw error
  }
}
