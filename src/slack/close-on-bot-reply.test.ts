import { beforeEach, describe, expect, it } from 'vitest'
import { openTestDatabase } from '../db/test-database.js'
import { createBoard } from '../domain/boards.js'
import { clearRequestEventListeners } from '../domain/events.js'
import { changeStage, findRequestBySlackThread, listActivities } from '../domain/requests.js'
import type { BoardInputs } from '../domain/types.js'
import { boardSettingsSchema } from '../server/schemas.js'
import type { SlackApi } from './api.js'
import { createHandlers } from './handlers.js'
import { messagesFor } from './messages.js'

const CHANNEL = 'C0000000001'
const REQUESTER = 'U0000000001'
const CLOSER = 'U0000000005'
const CLOSER_ID = 'B0000000005'

function setup(inputs: Partial<BoardInputs> = {}, boards?: string[]) {
  createBoard({
    id: 'shipping',
    name: 'Shipping',
    prefix: 'SHP-',
    settings: {
      inputs: {
        slackChannelId: CHANNEL,
        slackCloseReply: { botIds: [CLOSER], text: 'Ticket closed' },
        ...inputs,
      },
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
      return { name: `User ${userId}`, ...(userId === CLOSER ? { isBot: true } : {}) }
    },
    async userIdOfBot(botId) {
      return botId === CLOSER_ID ? CLOSER : undefined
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
  const deps = {
    api,
    baseUrl: 'https://propolis.example.com',
    botUserId: 'U0000000099',
    messages: messagesFor('en'),
  }
  const opening = createHandlers(deps)
  const replying = boards ? createHandlers({ ...deps, boards }) : opening
  return {
    open: () =>
      opening.onMessage({ ts: '100.1', channel: CHANNEL, user: REQUESTER, text: 'Where is my box?' }),
    reply: (more: Record<string, unknown> = {}) =>
      replying.onMessage({
        ts: '100.2',
        thread_ts: '100.1',
        channel: CHANNEL,
        subtype: 'bot_message',
        bot_id: CLOSER_ID,
        text: 'Ticket closed :white_check_mark:',
        ...more,
      }),
    request: () => findRequestBySlackThread(CHANNEL, '100.1'),
  }
}

function activitiesOf(id: string | undefined, kind: string) {
  return listActivities(id as string).filter((item) => item.kind === kind)
}

describe('close with the reply of a bot', () => {
  beforeEach(() => {
    openTestDatabase()
    clearRequestEventListeners()
  })

  it('closes the request as resolved, in the name of the bot, without adding a message', async () => {
    const board = setup()
    await board.open()
    await board.reply()
    const request = board.request()
    expect(request).toMatchObject({ stage: 'done', resolution: 'resolved' })
    expect(activitiesOf(request?.id, 'stage_changed')).toMatchObject([
      { actorId: `slack:${CLOSER}`, origin: 'slack' },
    ])
    expect(activitiesOf(request?.id, 'message')).toHaveLength(0)
  })

  it('reads the reply in any case, accent, bold or emoji, by the bot id too', async () => {
    const board = setup({ slackCloseReply: { botIds: ['B0000000007'], text: 'Café closed ✅' } })
    await board.open()
    await board.reply({
      bot_id: 'B0000000007',
      text: '*CAFE CLOSED* :tada: \u{1F44D}\u{1F3FD} \u{1F1E7}\u{1F1F7}',
    })
    expect(board.request()?.stage).toBe('done')
  })

  it('keeps a request that the team already closed as it is', async () => {
    const board = setup()
    await board.open()
    const id = board.request()?.id as string
    changeStage({ requestId: id, stage: 'done', resolution: 'canceled' })
    await board.reply()
    expect(board.request()?.resolution).toBe('canceled')
  })

  it('ignores another text, another bot, a person and a post outside the thread', async () => {
    const board = setup()
    await board.open()
    await board.reply({ text: 'Ticket closed by mistake' })
    await board.reply({ bot_id: 'B0000000006' })
    await board.reply({ subtype: undefined, bot_id: undefined, user: REQUESTER })
    await board.reply({ ts: '100.3', thread_ts: undefined })
    expect(board.request()?.stage).toBe('new')
  })

  it('does nothing on a board without the setting, or served by another Slack app', async () => {
    const without = setup({ slackCloseReply: undefined })
    await without.open()
    await without.reply()
    expect(without.request()?.stage).toBe('new')
    openTestDatabase()
    const elsewhere = setup({}, ['other'])
    await elsewhere.open()
    await elsewhere.reply()
    expect(elsewhere.request()?.stage).toBe('new')
  })

  it('refuses a text with no words', () => {
    const withText = (text: string) =>
      boardSettingsSchema.safeParse({
        inputs: { slackCloseReply: { botIds: [CLOSER_ID], text } },
        types: [],
        fields: [],
        rotation: [],
        rules: {},
      }).success
    expect(withText('Ticket closed')).toBe(true)
    expect(withText(' :white_check_mark: ✅ ')).toBe(false)
  })
})
