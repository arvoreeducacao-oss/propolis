import { beforeEach, describe, expect, it } from 'vitest'
import { openTestDatabase } from '../db/test-database.js'
import { createBoard } from '../domain/boards.js'
import { clearRequestEventListeners } from '../domain/events.js'
import { upsertSlackPerson } from '../domain/people.js'
import { findRequestBySlackThread, listActivities } from '../domain/requests.js'
import type { BoardSettings } from '../domain/types.js'
import { boardSettingsSchema } from '../server/schemas.js'
import type { SlackApi } from './api.js'
import { createHandlers } from './handlers.js'
import { messagesFor } from './messages.js'

const CHANNEL = 'C0000000001'
const REQUESTER = 'U0000000001'
const MEMBER = 'U0000000002'
const ROBOT = 'U0000000005'
const PROPOLIS = 'U0000000099'

function setup(settings: Partial<BoardSettings> = {}, boards?: string[]) {
  createBoard({
    id: 'finance',
    name: 'Finance',
    prefix: 'FIN-',
    settings: {
      inputs: { slackChannelId: CHANNEL },
      rules: { closeOnReaction: 'white_check_mark' },
      ...settings,
    } as never,
  })
  const api: SlackApi = {
    async postMessage() {
      return '9000.1'
    },
    async openDirectMessage(userId) {
      return `D-${userId}`
    },
    async fetchProfile(userId) {
      return { name: `User ${userId}`, ...(userId === ROBOT ? { isBot: true } : {}) }
    },
    async permalink() {
      return 'https://slack.example.com'
    },
    async downloadFile() {
      return undefined
    },
    async uploadFiles() {
      return []
    },
  }
  const handlers = createHandlers({
    api,
    baseUrl: 'https://propolis.example.com',
    botUserId: PROPOLIS,
    messages: messagesFor('en'),
  })
  const reacting = boards
    ? createHandlers({
        api,
        baseUrl: 'https://propolis.example.com',
        botUserId: PROPOLIS,
        messages: messagesFor('en'),
        boards,
      })
    : handlers
  return {
    open: () => handlers.onMessage({ ts: '100.1', channel: CHANNEL, user: REQUESTER, text: 'Refund 1234' }),
    reply: (ts: string) =>
      handlers.onMessage({ ts, thread_ts: '100.1', channel: CHANNEL, user: MEMBER, text: 'On it' }),
    react: (user: string, reaction = 'white_check_mark', ts = '100.1') =>
      reacting.onReaction({ user, reaction, item: { type: 'message', channel: CHANNEL, ts } }),
    request: () => findRequestBySlackThread(CHANNEL, '100.1'),
  }
}

describe('close with a reaction', () => {
  beforeEach(async () => {
    await openTestDatabase()
    clearRequestEventListeners()
  })

  it('closes the request as resolved, in the name of who reacted', async () => {
    const board = setup()
    await board.open()
    await board.react(MEMBER)
    const request = board.request()
    expect(request).toMatchObject({ stage: 'done', resolution: 'resolved' })
    const change = listActivities(request?.id as string).find((item) => item.kind === 'stage_changed')
    expect(change).toMatchObject({ actorId: `slack:${MEMBER}`, origin: 'slack' })
  })

  it('closes once when more than one person reacts', async () => {
    const board = setup()
    await board.open()
    await board.react(MEMBER)
    await board.react(REQUESTER)
    const changes = listActivities(board.request()?.id as string).filter(
      (item) => item.kind === 'stage_changed',
    )
    expect(changes).toHaveLength(1)
  })

  it('ignores another emoji, a reaction on a reply and the reaction of a bot', async () => {
    const board = setup()
    await board.open()
    await board.reply('100.2')
    await board.react(MEMBER, 'eyes')
    await board.react(MEMBER, 'white_check_mark', '100.2')
    await board.react(ROBOT)
    await board.react(PROPOLIS)
    expect(board.request()?.stage).toBe('new')
  })

  it('does nothing on a board without the rule', async () => {
    const board = setup({ rules: {} })
    await board.open()
    await board.react(MEMBER)
    expect(board.request()?.stage).toBe('new')
  })

  it('counts only the members of a restricted board', async () => {
    const member = upsertSlackPerson({ slackUserId: MEMBER, name: 'Member' })
    const board = setup({ access: { members: [member.id] } })
    await board.open()
    await board.react(REQUESTER)
    expect(board.request()?.stage).toBe('new')
    await board.react(MEMBER)
    expect(board.request()?.stage).toBe('done')
  })

  it('leaves the request to the Slack app that serves the board', async () => {
    const board = setup({}, ['other'])
    await board.open()
    await board.react(MEMBER)
    expect(board.request()?.stage).toBe('new')
  })

  it('refuses an emoji written with colons', () => {
    const base = { inputs: {}, types: [], fields: [], rotation: [] }
    expect(
      boardSettingsSchema.safeParse({ ...base, rules: { closeOnReaction: 'white_check_mark' } }).success,
    ).toBe(true)
    expect(
      boardSettingsSchema.safeParse({ ...base, rules: { closeOnReaction: ':white_check_mark:' } }).success,
    ).toBe(false)
  })
})
