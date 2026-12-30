import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openTestDatabase } from '../db/test-database.js'
import type { ApiToken } from '../domain/api-tokens.js'
import { findApproval, returnApproval } from '../domain/approvals.js'
import { createBoard, defaultSettings } from '../domain/boards.js'
import { clearRequestEventListeners, onRequestEvent } from '../domain/events.js'
import { upsertSlackPerson } from '../domain/people.js'
import { assignOwner, createRequest, listActivities } from '../domain/requests.js'
import type { RequestEvent } from '../domain/types.js'
import { replyToRequestTool, requestApprovalTool } from '../mcp/tools.js'
import { type ApprovalNotice, notifier, setNotifier, type ThreadFile } from '../notify.js'
import { sendWaitingApprovals, sweepWaitingApprovals } from './approval-pictures.js'
import { buildBriefing } from './briefing.js'
import { agentWebhookRoutes, signStandardPayload } from './webhook.js'

const SECRET = `whsec_${Buffer.from('a-standard-secret-of-32-bytes-ok').toString('base64')}`
const OWNER = 'slack:U0000000010'
const PICTURES = [
  { file: 'before.png', label: 'Before' },
  { file: 'after.png', label: 'After' },
]

interface Turn {
  text: string
  files: string[]
}

describe('approvals with pictures', () => {
  let token: ApiToken
  let requestId: string
  let turns: Map<string, Turn>
  let uploads: ThreadFile[][]
  let cards: { personId: string; notice: ApprovalNotice }[]
  let threadFiles: string[]
  let events: RequestEvent[]
  let failUploads: boolean
  let previous: ReturnType<typeof notifier>

  const fetchImpl = vi.fn(async (url: string) => {
    const file = /\/responses\/([^/]+)\/files\/([^/]+)\/content$/.exec(url)
    if (file) return new Response(`${file[1]}:${file[2]}`)
    const id = url.split('/').at(-1) ?? ''
    const turn = turns.get(id)
    if (!turn) return new Response('gone', { status: 404 })
    return Response.json({
      id,
      status: 'completed',
      created_at: Math.floor(Date.now() / 1000) - 60,
      output: turn.text
        ? [
            {
              type: 'message',
              content: [
                {
                  type: 'output_text',
                  text: turn.text,
                  annotations: turn.files.map((filename) => ({
                    type: 'container_file_citation',
                    file_id: filename,
                    filename,
                  })),
                },
              ],
            },
          ]
        : [],
      metadata: { requestId },
    })
  })

  beforeEach(() => {
    openTestDatabase()
    clearRequestEventListeners()
    events = []
    onRequestEvent((event) => {
      events.push(event)
    })
    process.env.PROPOLIS_AGENT_TEST_SECRET = SECRET
    turns = new Map()
    uploads = []
    cards = []
    threadFiles = []
    failUploads = false
    fetchImpl.mockClear()
    upsertSlackPerson({ slackUserId: 'U0000000010', name: 'Owner' })
    createBoard({
      id: 'ops',
      name: 'Ops',
      prefix: 'OPS-',
      settings: {
        ...defaultSettings(),
        rotation: [{ personId: OWNER }],
        agent: {
          enabled: true,
          name: 'Helper',
          endpoint: 'https://agents.example.com/v1',
          model: 'helper',
          secretEnv: 'PROPOLIS_AGENT_TEST_SECRET',
          replyMode: 'tool',
        } as never,
      },
    })
    requestId = createRequest({ boardId: 'ops', title: 'The list jumps', requesterId: 'slack:U1' }).id
    assignOwner({ requestId, ownerId: OWNER })
    token = { id: 'connector', name: 'connector', createdAt: '' }
    previous = notifier()
    setNotifier({
      async sendDirectMessage() {},
      async postToRequestThread() {},
      async postToChannel() {
        return undefined
      },
      async threadLink() {
        return undefined
      },
      async uploadToRequestThread(_id, files) {
        threadFiles.push(...files.map((file) => file.name))
        return files.map((file) => ({ name: file.name, url: `https://files.example.com/${file.name}` }))
      },
      async uploadApprovalPictures(_notice, files) {
        if (failUploads) throw new Error('ratelimited')
        uploads.push(files)
        return files.map((file) => ({ name: file.name, url: `https://files.example.com/${file.name}` }))
      },
      async sendApproval(personId, notice) {
        cards.push({ personId, notice })
        return true
      },
    })
  })

  afterEach(() => setNotifier(previous))

  async function ask(pictures = PICTURES): Promise<string> {
    const asked = await requestApprovalTool(token, {
      id: requestId,
      title: 'Publish the new height of the list?',
      text: 'The list keeps its place.',
      approve_label: 'Publish',
      pictures,
    })
    expect(asked).toMatchObject({ status: 'pending', notified: false, waits_for_pictures: true })
    return String(asked.approval_id)
  }

  async function endTurn(id: string, turn: Turn, type = 'response.completed'): Promise<void> {
    turns.set(id, turn)
    const raw = JSON.stringify({ id: `evt_${id}`, type, data: { id } })
    const timestamp = String(Math.floor(Date.now() / 1000))
    const work: Promise<unknown>[] = []
    const response = await agentWebhookRoutes({ baseUrl: 'https://board.example.com' } as never, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onFilesPublished: (published) => work.push(published),
      onApprovalsSent: (sent) => work.push(sent),
    }).request('/ops', {
      method: 'POST',
      headers: {
        'webhook-id': `wh_${id}`,
        'webhook-timestamp': timestamp,
        'webhook-signature': `v1,${signStandardPayload(SECRET, `wh_${id}`, timestamp, raw)}`,
      },
      body: raw,
    })
    expect(response.status).toBe(202)
    await Promise.all(work)
  }

  const names = () => cards.map(({ notice }) => notice.attachments?.map((picture) => picture.name))

  it('holds the card until the turn ends and sends it with the pictures in the order asked', async () => {
    const id = await ask()
    expect(cards).toHaveLength(0)
    await endTurn('resp_1', { text: 'Asked the owner.', files: ['after.png', 'before.png', 'numbers.csv'] })
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatchObject({
      personId: OWNER,
      notice: { requestId, approvalId: id, approveLabel: 'Publish' },
    })
    expect(cards[0]?.notice.attachments).toEqual([
      { name: 'Before', url: 'https://files.example.com/before.png', mimetype: 'image/png' },
      { name: 'After', url: 'https://files.example.com/after.png', mimetype: 'image/png' },
    ])
    expect(uploads[0]?.map((file) => new TextDecoder().decode(file.data))).toEqual([
      'resp_1:before.png',
      'resp_1:after.png',
    ])
    const requested = listActivities(requestId).find((activity) => activity.kind === 'approval_requested')
    expect(requested?.data.attachments).toHaveLength(2)
    await endTurn('resp_2', { text: 'Nothing new.', files: [] })
    expect(cards).toHaveLength(1)
  })

  it('takes a picture saved in an earlier turn, and the newest one when there are two', async () => {
    await endTurn('resp_1', { text: 'Opened the change.', files: ['before.png', 'after.png'] })
    await new Promise((resolve) => setTimeout(resolve, 5))
    await ask()
    await endTurn('resp_2', { text: 'Asked the owner.', files: ['after.png'] })
    expect(names()).toEqual([['Before', 'After']])
    expect(uploads.at(-1)?.map((file) => new TextDecoder().decode(file.data))).toEqual([
      'resp_1:before.png',
      'resp_2:after.png',
    ])
  })

  it('sends the card when the turn ends without any text', async () => {
    await endTurn('resp_1', { text: 'Opened the change.', files: ['before.png', 'after.png'] })
    await ask()
    await endTurn('resp_2', { text: '', files: [] })
    expect(names()).toEqual([['Before', 'After']])
  })

  it('gives the approval back to the agent when a picture is missing, and never sends that card', async () => {
    const id = await ask()
    await endTurn('resp_1', { text: 'Asked the owner.', files: ['after.png'] })
    expect(cards).toHaveLength(0)
    expect(findApproval(requestId, id)?.status).toBe('returned')
    await vi.waitFor(() =>
      expect(events.some((event) => event.name === 'request.approval_decided')).toBe(true),
    )
    const event = events.find((item) => item.name === 'request.approval_decided') as RequestEvent
    expect(buildBriefing(event)).toContain('not among the files you saved: before.png')
  })

  it('sends the second card anyway, saying which picture is missing', async () => {
    await ask()
    await endTurn('resp_1', { text: 'Asked the owner.', files: ['after.png'] })
    await ask()
    await endTurn('resp_2', { text: 'Asked again.', files: [] })
    expect(names()).toEqual([['After']])
    expect(cards[0]?.notice.missingPictures).toEqual(['Before'])
  })

  it('keeps the pictures of the card out of the reply to the requester', async () => {
    replyToRequestTool(token, { id: requestId, text: 'Found it.' })
    await ask()
    await endTurn('resp_1', { text: 'Done.', files: ['before.png', 'after.png', 'numbers.csv'] })
    expect(threadFiles).toEqual(['numbers.csv'])
    expect(names()).toEqual([['Before', 'After']])
  })

  it('tries again from the sweep when the upload failed or the end of the turn never arrived', async () => {
    await ask()
    failUploads = true
    await endTurn('resp_1', { text: 'Asked the owner.', files: ['before.png', 'after.png'] })
    expect(cards).toHaveLength(0)
    failUploads = false
    const sweep = (minutes: number) =>
      sweepWaitingApprovals(new Date(Date.now() + minutes * 60_000), fetchImpl as unknown as typeof fetch)
    await sweep(5)
    expect(cards).toHaveLength(0)
    await sweep(45)
    expect(names()).toEqual([['Before', 'After']])
    await sweep(46)
    expect(cards).toHaveLength(1)
  })

  it('sends one card when two calls settle the same approval at once', async () => {
    await endTurn('resp_1', { text: 'Opened the change.', files: ['before.png', 'after.png'] })
    await ask()
    const input = {
      agent: { endpoint: 'https://agents.example.com/v1', model: 'helper' } as never,
      requestId,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }
    await Promise.all([sendWaitingApprovals(input), sendWaitingApprovals(input)])
    expect(cards).toHaveLength(1)
  })

  it('refuses a file that Slack does not show as a picture', async () => {
    await expect(ask([{ file: 'before.pdf', label: 'Before' }])).rejects.toThrow(/is not a png, jpg or gif/)
  })

  it('ignores a returned approval of a request that is gone', () => {
    expect(() =>
      returnApproval({ requestId: 'OPS-99', approvalId: 'x', title: 't' } as never, ['before.png']),
    ).not.toThrow()
  })
})
