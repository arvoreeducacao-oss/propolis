import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openTestDatabase } from '../db/test-database.js'
import { createBoard } from '../domain/boards.js'
import { clearRequestEventListeners } from '../domain/events.js'
import { findRequestBySlackThread, listActivities } from '../domain/requests.js'
import type { BoardSettings, SlackForm } from '../domain/types.js'
import { boardSettingsSchema } from '../server/schemas.js'
import type { PostInput, SlackApi } from './api.js'
import { readForm } from './forms.js'
import { createHandlers } from './handlers.js'
import { messagesFor } from './messages.js'

const CHANNEL = 'C0000000001'
const FORM_BOT = 'U0000000005'
const FORM_BOT_ID = 'B0000000005'

const form: SlackForm = {
  botIds: [FORM_BOT],
  labels: ['Request id', 'Date', 'Handled by', 'Details', 'Kind'],
  requester: 'Requested by',
  title: ['Subject', 'Project'],
  type: 'Subject',
  priority: { label: 'Priority', values: { High: 'high', Moderate: 'medium', Low: 'low' } },
  fields: { project: 'Project', holder: 'Ticket owner', kind: 'Kind' },
}

const settings = {
  inputs: { slackChannelId: CHANNEL, slackForms: [form] },
  types: [
    { key: 'refund', label: 'Refund', color: '#333333' },
    { key: 'invoice', label: 'Invoice', color: '#444444' },
  ],
  fields: [
    { key: 'project', label: 'Project', kind: 'text' },
    { key: 'holder', label: 'Ticket owner', kind: 'person' },
    {
      key: 'kind',
      label: 'Kind',
      kind: 'select',
      options: [
        { value: 'problem', label: 'Problem' },
        { value: 'question', label: 'Question' },
      ],
    },
  ],
  rotation: [],
  rules: {},
} as unknown as BoardSettings

function post(overrides: Record<string, string> = {}, details = 'Please refund the order.') {
  const value = (label: string, fallback: string) => overrides[label] ?? fallback
  return [
    '*Request for Finance*',
    'Request id: Rec0TEST',
    `Requested by: ${value('Requested by', '<@U0000000001>')}`,
    'Date: January 4th, 2027 at 9:00 AM UTC',
    '',
    '*Subject*',
    value('Subject', 'Refund'),
    '*Ticket owner*',
    value('Ticket owner', '<@U0000000002>'),
    '*Project*',
    value('Project', '1234'),
    '*Handled by*',
    '',
    '*Priority*',
    value('Priority', ':red_circle: High'),
    '*Details*',
    details,
    '',
    '*Kind*',
    value('Kind', 'Problem'),
  ].join('\n')
}

function setup(userIdOfBot?: SlackApi['userIdOfBot']) {
  const posts: PostInput[] = []
  const api: SlackApi = {
    async postMessage(input) {
      posts.push(input)
      return '9000.1'
    },
    async openDirectMessage(userId) {
      return `D-${userId}`
    },
    async fetchProfile(userId) {
      return { name: `User ${userId}`, ...(userId === FORM_BOT ? { isBot: true } : {}) }
    },
    userIdOfBot,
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
    botUserId: 'U0000000099',
    messages: messagesFor('en'),
  })
  let clock = 100
  return async (text: string, more: Record<string, unknown> = {}) => {
    clock += 1
    const ts = `${clock}.1`
    await handlers.onMessage({
      ts,
      channel: CHANNEL,
      user: FORM_BOT,
      bot_id: FORM_BOT_ID,
      text,
      ...more,
    })
    return findRequestBySlackThread(CHANNEL, ts)
  }
}

describe('readForm', () => {
  it('reads a label before a colon and a label on its own line, and leaves out an empty answer', () => {
    const values = readForm(form, post())
    expect(values.get('Requested by')).toBe('<@U0000000001>')
    expect(values.get('Subject')).toBe('Refund')
    expect(values.get('Details')).toBe('Please refund the order.')
    expect(values.has('Handled by')).toBe(false)
  })

  it('keeps an answer whole when it has bold lines and lines that look like a label', () => {
    const details = ['*Ana Lima*', 'Project: the one of last year', 'Kind: urgent', 'Bank 1'].join('\n')
    const values = readForm(form, post({}, details))
    expect(values.get('Details')).toBe(details)
    expect(values.get('Project')).toBe('1234')
    expect(values.get('Kind')).toBe('Problem')
  })

  it('reads a form with every label before a colon, bold or not, in any case and accent', () => {
    const inline: SlackForm = { botIds: [FORM_BOT], requester: 'Sent by', fields: { a: 'Résumé' } }
    const values = readForm(inline, '*Sent by:* <@U0000000001>\nRESUME: first line\nsecond line')
    expect(values.get('Sent by')).toBe('<@U0000000001>')
    expect(values.get('Résumé')).toBe('first line\nsecond line')
  })
})

describe('requests of a Slack form', () => {
  beforeEach(() => {
    openTestDatabase()
    clearRequestEventListeners()
    createBoard({ id: 'finance', name: 'Finance', prefix: 'FIN-', settings })
  })

  it('opens in the name of the person who filled the form, with type, priority, fields and title', async () => {
    const request = await setup()(post())
    expect(request).toMatchObject({
      title: 'Refund · 1234',
      type: 'refund',
      priority: 'high',
      requesterId: 'slack:U0000000001',
      fields: { project: '1234', holder: 'slack:U0000000002', kind: 'problem' },
    })
    expect(request?.description).toContain('Please refund the order.')
    expect(listActivities(request?.id as string)[0]?.actorId).toBe('slack:U0000000001')
  })

  it('still opens the request when an answer is unknown or nobody is named', async () => {
    const request = await setup()(
      post({ 'Requested by': 'someone', Subject: 'Other', Priority: 'Whenever', Kind: 'Praise' }),
    )
    expect(request).toMatchObject({
      title: 'Other · 1234',
      priority: 'medium',
      requesterId: `slack:${FORM_BOT}`,
      fields: { project: '1234' },
    })
    expect(request?.type).toBeUndefined()
    expect(request?.fields.kind).toBeUndefined()
  })

  it('does not open a request in the name of a bot that the form mentions', async () => {
    const request = await setup()(post({ 'Requested by': '<@U0000000005>' }))
    expect(request?.requesterId).toBe(`slack:${FORM_BOT}`)
  })

  it('reads a form of the workflow builder, which posts with a bot id and no user', async () => {
    const userIdOfBot = vi.fn(async (botId: string) => (botId === FORM_BOT_ID ? FORM_BOT : undefined))
    const send = setup(userIdOfBot)
    const workflow = { user: undefined, username: 'Finance requests' }
    const first = await send(post(), { ...workflow, subtype: 'bot_message' })
    expect(first).toMatchObject({ title: 'Refund · 1234', type: 'refund', requesterId: 'slack:U0000000001' })
    const second = await send(post({ 'Requested by': 'someone' }), workflow)
    expect(second?.requesterId).toBe(`slack:${FORM_BOT}`)
    expect(userIdOfBot).toHaveBeenCalledTimes(1)
  })

  it('keeps ignoring a bot without a user that the board does not list, and asks again after a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const userIdOfBot = vi
      .fn<(botId: string) => Promise<string | undefined>>()
      .mockResolvedValueOnce('U0000000006')
      .mockRejectedValueOnce(new Error('ratelimited'))
      .mockResolvedValueOnce(FORM_BOT)
    const send = setup(userIdOfBot)
    const workflow = { user: undefined, subtype: 'bot_message' }
    expect(await send(post(), { ...workflow, bot_id: 'B0000000006' })).toBeUndefined()
    expect(await send(post(), workflow)).toBeUndefined()
    expect(await send(post(), workflow)).toMatchObject({ requesterId: 'slack:U0000000001' })
    vi.mocked(console.error).mockRestore()
  })

  it('takes the first answer that is a type of the board', async () => {
    const request = await setup()(post({ Subject: 'Other, Invoice' }))
    expect(request?.type).toBe('invoice')
  })

  it('reads a person who copies the form as an ordinary message of that person', async () => {
    const request = await setup()(post({ 'Requested by': '<@U0000000002>' }), {
      user: 'U0000000003',
      bot_id: undefined,
    })
    expect(request?.requesterId).toBe('slack:U0000000003')
    expect(request?.type).toBeUndefined()
  })
})

describe('the settings of a Slack form', () => {
  const withFields = (fields: Record<string, string>) =>
    boardSettingsSchema.safeParse({
      ...settings,
      fields: [
        ...settings.fields,
        {
          key: 'people',
          label: 'People',
          kind: 'list',
          list: { columns: [{ key: 'n', label: 'N', kind: 'text' }] },
        },
      ],
      inputs: { slackChannelId: CHANNEL, slackForms: [{ ...form, fields }] },
    })

  it('refuses two forms posted by the same bot', () => {
    const both = (second: string) =>
      boardSettingsSchema.safeParse({
        ...settings,
        inputs: { slackChannelId: CHANNEL, slackForms: [form, { ...form, botIds: [second] }] },
      }).success
    expect(both(FORM_BOT)).toBe(false)
    expect(both('U0000000006')).toBe(true)
  })

  it('takes a form that fills fields of the board', () => {
    expect(withFields({ project: 'Project' }).success).toBe(true)
  })

  it('refuses a field the board does not have, and a list field', () => {
    expect(withFields({ missing: 'Project' }).success).toBe(false)
    expect(withFields({ people: 'Project' }).success).toBe(false)
  })
})
