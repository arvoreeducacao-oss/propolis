import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openTestDatabase } from '../db/test-database.js'
import { readsRequest } from '../domain/access.js'
import { createBoard, getBoardOrThrow, updateBoard } from '../domain/boards.js'
import { clearRequestEventListeners, onRequestEvent } from '../domain/events.js'
import { upsertSlackPerson } from '../domain/people.js'
import { addMessage, findRequestBySlackThread, getRequest, listActivities } from '../domain/requests.js'
import type { PostInput, SlackApi } from './api.js'
import { hostedBoardApps } from './board-app.js'
import { createHandlers, createPendingWork } from './handlers.js'
import { messagesFor } from './messages.js'

const TECH_CHANNEL = 'C0TECH0001'
const PRODUCT_CHANNEL = 'C0PROD0001'
const BASE_URL = 'https://propolis.example.com'

type SentPost = PostInput & { via: string }

function fakeApi(name: string, posts: SentPost[], delayMs = 0): SlackApi {
  let counter = 0
  const prefix = name === 'main' ? '7000' : '8000'
  return {
    async postMessage(input) {
      counter += 1
      const ts = `${prefix}.${counter}`
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
      posts.push({ ...input, via: name })
      return ts
    },
    async openDirectMessage(userId) {
      return `D-${name}-${userId}`
    },
    async fetchProfile(userId) {
      return { name: `User ${userId}` }
    },
    async permalink(channel, ts) {
      return `https://slack.example.com/archives/${channel}/p${ts.replace('.', '')}`
    },
    async downloadFile() {
      return undefined
    },
    async uploadFiles() {
      return []
    },
  }
}

function connections(options: { mainDelayMs?: number; boards?: string[] } = {}) {
  const posts: SentPost[] = []
  const pending = createPendingWork()
  const messages = messagesFor('en')
  const main = createHandlers({
    api: fakeApi('main', posts, options.mainDelayMs),
    baseUrl: BASE_URL,
    botUserId: 'U0MAINBOT',
    messages,
    pending,
    hostedBoards: new Set(options.boards ?? ['tech']),
  })
  const tech = createHandlers({
    api: fakeApi('tech', posts),
    baseUrl: BASE_URL,
    botUserId: 'U0TECHBOT',
    messages,
    pending,
    boards: options.boards ?? ['tech'],
  })
  onRequestEvent(main.onRequestEvent)
  return { main, tech, posts }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 5))

function createPrivateBoard(slackApp: Record<string, string> = {}) {
  createBoard({
    id: 'tech-private',
    name: 'Tech private',
    prefix: 'PRV-',
    settings: {
      access: { members: ['slack:U0MEMBER1'] },
      inputs: {
        slackDirectMessages: true,
        slackApp: { botTokenEnv: 'PROPOLIS_SLACK_TEST_TECH_BOT_TOKEN', ...slackApp },
      },
    } as never,
  })
  const tech = getBoardOrThrow('tech')
  updateBoard('tech', {
    settings: { ...tech.settings, inputs: { ...tech.settings.inputs, slackDirectMessages: false } },
  })
}

describe('a board served by its own Slack app connection', () => {
  beforeEach(() => {
    openTestDatabase()
    clearRequestEventListeners()
    process.env.PROPOLIS_SLACK_TEST_TECH_BOT_TOKEN = 'xoxb-tech'
    process.env.PROPOLIS_SLACK_TEST_TECH_APP_TOKEN = 'xapp-tech'
    createBoard({
      id: 'tech',
      name: 'Tech',
      prefix: 'PED-',
      settings: {
        inputs: {
          slackChannelId: TECH_CHANNEL,
          slackDirectMessages: true,
          slackApp: { botTokenEnv: 'PROPOLIS_SLACK_TEST_TECH_BOT_TOKEN', appTokenEnv: 'PROPOLIS_SLACK_TEST_TECH_APP_TOKEN' },
        },
      } as never,
    })
    createBoard({
      id: 'produto',
      name: 'Produto',
      prefix: 'PRD-',
      settings: { inputs: { slackChannelId: PRODUCT_CHANNEL } } as never,
    })
  })

  afterEach(() => {
    delete process.env.PROPOLIS_SLACK_TEST_TECH_BOT_TOKEN
    delete process.env.PROPOLIS_SLACK_TEST_TECH_APP_TOKEN
  })

  it('lists the boards whose own app has both tokens set', () => {
    expect(hostedBoardApps()).toEqual([{ boardIds: ['tech'], botToken: 'xoxb-tech', appToken: 'xapp-tech' }])
    delete process.env.PROPOLIS_SLACK_TEST_TECH_APP_TOKEN
    expect(hostedBoardApps()).toEqual([])
  })

  it('opens one connection for all the boards that name the same app', () => {
    createPrivateBoard()
    expect(hostedBoardApps()).toEqual([
      { boardIds: ['tech', 'tech-private'], botToken: 'xoxb-tech', appToken: 'xapp-tech' },
    ])
  })

  it('does not open a second connection when two boards repeat the same tokens', () => {
    createPrivateBoard({ appTokenEnv: 'PROPOLIS_SLACK_TEST_TECH_APP_TOKEN' })
    expect(hostedBoardApps()).toEqual([
      { boardIds: ['tech', 'tech-private'], botToken: 'xoxb-tech', appToken: 'xapp-tech' },
    ])
  })

  it('leaves out a board whose app is connected by another service', () => {
    createPrivateBoard({ relaySecretEnv: 'PROPOLIS_SLACK_TEST_TECH_RELAY_SECRET' })
    expect(hostedBoardApps().map((app) => app.boardIds)).toEqual([['tech']])
  })

  it('keeps a direct message private in the restricted board that shares the app', async () => {
    createPrivateBoard()
    const { main, tech, posts } = connections({ boards: ['tech', 'tech-private'] })
    const direct = { channel: 'D0TECHDM01', channel_type: 'im', user: 'U0PERSON1' }
    await tech.onMessage({ ...direct, ts: '200.1', text: 'Make me a video' })
    await tech.onMessage({ ...direct, ts: '200.2', thread_ts: '200.1', text: 'With music' })
    await main.onMessage({ ...direct, ts: '200.3', thread_ts: '200.1', text: 'Seen by the main app' })

    const request = findRequestBySlackThread('D0TECHDM01', '200.1')
    if (!request) throw new Error('expected the request')
    expect(request.boardId).toBe('tech-private')
    expect(posts.every((post) => post.channel === 'D0TECHDM01')).toBe(true)
    const texts = listActivities(request.id)
      .filter((activity) => activity.kind === 'message')
      .map((activity) => activity.data.text)
    expect(texts).toEqual(['With music'])
    expect(readsRequest(request, 'slack:U0PERSON1')).toBe(true)
    expect(readsRequest(request, 'slack:U0MEMBER1')).toBe(true)
    expect(readsRequest(request, 'slack:U0PERSON2')).toBe(false)

    await tech.onMessage({ ts: '100.1', channel: TECH_CHANNEL, user: 'U0PERSON1', text: 'Login fails' })
    expect(findRequestBySlackThread(TECH_CHANNEL, '100.1')?.boardId).toBe('tech')
  })

  it('takes posts in its own channel and leaves the other boards to the main app', async () => {
    const { main, tech, posts } = connections()
    await main.onMessage({
      ts: '100.1',
      channel: TECH_CHANNEL,
      user: 'U0PERSON1',
      text: 'Seen by the main app',
    })
    expect(findRequestBySlackThread(TECH_CHANNEL, '100.1')).toBeUndefined()

    await tech.onMessage({ ts: '100.2', channel: TECH_CHANNEL, user: 'U0PERSON1', text: 'Login fails' })
    expect(findRequestBySlackThread(TECH_CHANNEL, '100.2')?.id).toBe('PED-1')
    expect(posts.at(-1)).toMatchObject({ via: 'tech', channel: TECH_CHANNEL, threadTs: '100.2' })

    await tech.onMessage({ ts: '100.3', channel: PRODUCT_CHANNEL, user: 'U0PERSON1', text: 'Not mine' })
    expect(findRequestBySlackThread(PRODUCT_CHANNEL, '100.3')).toBeUndefined()

    await main.onMessage({ ts: '100.4', channel: PRODUCT_CHANNEL, user: 'U0PERSON1', text: 'Feedback' })
    expect(findRequestBySlackThread(PRODUCT_CHANNEL, '100.4')?.id).toBe('PRD-1')
    expect(posts.at(-1)).toMatchObject({ via: 'main', channel: PRODUCT_CHANNEL, threadTs: '100.4' })
  })

  it('adds thread replies only through the connection that serves the board', async () => {
    const { main, tech } = connections()
    await tech.onMessage({ ts: '100.1', channel: TECH_CHANNEL, user: 'U0PERSON1', text: 'Help' })
    const reply = { thread_ts: '100.1', channel: TECH_CHANNEL, user: 'U0PERSON2' }
    await main.onMessage({ ...reply, ts: '100.2', text: 'From the main app' })
    await tech.onMessage({ ...reply, ts: '100.3', text: 'From the board app' })
    const texts = listActivities('PED-1')
      .filter((activity) => activity.kind === 'message')
      .map((activity) => activity.data.text)
    expect(texts).toEqual(['From the board app'])
  })

  it('opens a direct message to the board app in the board channel, through that app', async () => {
    const { main, tech, posts } = connections()
    await tech.onMessage({
      ts: '200.1',
      channel: 'D0TECHDM01',
      channel_type: 'im',
      user: 'U0PERSON1',
      text: 'Report is empty',
    })
    const request = findRequestBySlackThread(TECH_CHANNEL, '8000.1')
    expect(request?.id).toBe('PED-1')
    expect(request?.slack?.source).toBe('dm')
    expect(posts.every((post) => post.via === 'tech')).toBe(true)
    expect(posts.at(-1)).toMatchObject({ channel: 'D0TECHDM01', threadTs: '200.1' })
    expect(posts.at(-1)?.text).toContain(`<#${TECH_CHANNEL}>`)

    posts.length = 0
    await main.onMessage({
      ts: '200.2',
      channel: 'D0MAINDM01',
      channel_type: 'im',
      user: 'U0PERSON1',
      text: 'Hello main app',
    })
    expect(getRequest('PED-2')).toBeUndefined()
    expect(posts).toEqual([
      expect.objectContaining({
        via: 'main',
        channel: 'D0MAINDM01',
        text: messagesFor('en').directMessagesDisabled,
      }),
    ])
  })

  it('posts a board comment as the person and does not count the echo from the board app twice', async () => {
    const { tech, posts } = connections({ mainDelayMs: 20 })
    await tech.onMessage({ ts: '100.1', channel: TECH_CHANNEL, user: 'U0PERSON1', text: 'Help' })
    upsertSlackPerson({ slackUserId: 'U0PERSON2', name: 'Bruno Lima', slackUserToken: 'xoxp-bruno' })
    posts.length = 0

    addMessage({
      requestId: 'PED-1',
      text: 'Checking now',
      voice: 'team',
      actorId: 'slack:U0PERSON2',
      origin: 'board',
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await tech.onMessage({
      ts: '7000.1',
      thread_ts: '100.1',
      channel: TECH_CHANNEL,
      user: 'U0PERSON2',
      text: 'Checking now',
    })
    await flush()

    expect(posts).toEqual([expect.objectContaining({ via: 'main', token: 'xoxp-bruno', threadTs: '100.1' })])
    const messages = listActivities('PED-1').filter((activity) => activity.kind === 'message')
    expect(messages.map((activity) => [activity.data.text, activity.slackTs])).toEqual([
      ['Checking now', '7000.1'],
    ])
  })

  it('answers in its threads through the board app when no person token exists', async () => {
    const { tech, posts } = connections()
    await tech.onMessage({ ts: '100.1', channel: TECH_CHANNEL, user: 'U0PERSON1', text: 'Help' })
    upsertSlackPerson({ slackUserId: 'U0PERSON3', name: 'Carla' })
    posts.length = 0
    addMessage({
      requestId: 'PED-1',
      text: 'On it',
      voice: 'team',
      actorId: 'slack:U0PERSON3',
      origin: 'board',
    })
    await flush()
    expect(posts).toEqual([
      expect.objectContaining({ via: 'main', token: 'xoxb-tech', username: 'Carla', threadTs: '100.1' }),
    ])
  })
})
