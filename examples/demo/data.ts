import { requestApproval } from '../../src/domain/approvals.js'
import { createBoard } from '../../src/domain/boards.js'
import {
  addStream,
  createInitiative,
  createMilestone,
  createTask,
  linkRequest,
  type TaskStatus,
  weekOf,
} from '../../src/domain/initiatives.js'
import { upsertEmailPerson } from '../../src/domain/people.js'
import { saveImportedRequest } from '../../src/domain/requests.js'
import type { Activity, BoardSettings, Priority, Request, Resolution, Stage } from '../../src/domain/types.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

type Step = Omit<Activity, 'id' | 'requestId'>

interface Seed {
  board: 'tech' | 'repairs' | 'people'
  number: number
  title: string
  text?: string
  from: string
  owner?: string
  stage: Stage
  resolution?: Resolution
  type: string
  priority?: Priority
  fields?: Record<string, string>
  ago: number
  steps?: (at: (minutesAfter: number) => string) => Step[]
}

const PREFIX = { tech: 'REQ-', repairs: 'FIX-', people: 'PPL-' } as const

export const AGENT = 'Scout'
export const MENU_REQUEST = 'REQ-148'

export interface Team {
  sam: string
  priya: string
  leo: string
  nora: string
  maya: string
  tom: string
  ines: string
}

export function seedPeople(): Team {
  const person = (name: string) =>
    upsertEmailPerson({ name, email: `${name.split(' ')[0]?.toLowerCase()}@northwind.example` }).id
  return {
    sam: person('Sam Okafor'),
    priya: person('Priya Raman'),
    leo: person('Leo Duarte'),
    nora: person('Nora Lind'),
    maya: person('Maya Chen'),
    tom: person('Tom Becker'),
    ines: person('Ines Moreau'),
  }
}

export function seedBoards(team: Team): void {
  const rules: BoardSettings['rules'] = {
    nudgeAtHour: 9,
    nudgeAfterDays: 2,
    notifyOwnerOnReply: true,
    autoCloseAfterBusinessDays: 3,
    stillNeededAfterDays: 14,
  }
  createBoard({
    id: 'tech',
    name: 'Tech',
    prefix: PREFIX.tech,
    description: 'Tills, website and stock app. Bugs, questions and new ideas from every store.',
    nextNumber: 149,
    settings: {
      inputs: { form: true },
      types: [
        { key: 'bug', label: 'Bug', color: '#D65A44' },
        { key: 'question', label: 'Question', color: '#5B7FD6' },
        { key: 'request', label: 'Request', color: '#9A9AA3' },
      ],
      fields: [
        {
          key: 'product',
          label: 'Product',
          kind: 'select',
          groupable: true,
          options: [
            { value: 'website', label: 'Website' },
            { value: 'till', label: 'Till' },
            { value: 'stock', label: 'Stock app' },
          ],
        },
        { key: 'store', label: 'Store', kind: 'text' },
      ],
      agent: { enabled: true, name: AGENT, endpoint: 'https://agents.example.com/v1', model: 'scout' },
      rotation: [{ personId: team.sam }, { personId: team.priya }],
      rules,
    },
  })
  createBoard({
    id: 'repairs',
    name: 'Repairs',
    prefix: PREFIX.repairs,
    description: 'Anything broken in a store: machines, lights, doors and water.',
    nextNumber: 63,
    settings: {
      inputs: { form: true },
      types: [
        { key: 'machine', label: 'Machine', color: '#D65A44' },
        { key: 'building', label: 'Building', color: '#5B7FD6' },
      ],
      stages: [
        { key: 'new', label: 'Reported' },
        { key: 'investigating', label: 'Getting a quote' },
        { key: 'waiting_requester', label: 'Choosing a time' },
        { key: 'doing', label: 'Booked' },
        { key: 'done', label: 'Fixed' },
      ],
      fields: [{ key: 'store', label: 'Store', kind: 'text' }],
      rotation: [{ personId: team.tom }],
      rules,
    },
  })
  createBoard({
    id: 'people',
    name: 'People',
    prefix: PREFIX.people,
    description: 'Contracts, time off and pay. Only the people team sees every request.',
    nextNumber: 28,
    settings: {
      access: { members: [team.ines, team.sam] },
      inputs: { form: true },
      types: [
        { key: 'time-off', label: 'Time off', color: '#3A9D74' },
        { key: 'contract', label: 'Contract', color: '#8172D8' },
      ],
      fields: [],
      rotation: [{ personId: team.ines }],
      rules,
    },
  })
}

function seedRequest(seed: Seed, now: number): Request {
  const createdAt = now - seed.ago
  const at = (minutesAfter: number) => new Date(createdAt + minutesAfter * MINUTE).toISOString()
  const steps = seed.steps?.(at) ?? []
  const last = steps.at(-1)?.at ?? at(0)
  const staged = steps.filter((step) => step.kind === 'stage_changed').at(-1)?.at ?? at(0)
  const voiced = steps.filter((step) => step.voice).at(-1)
  const request: Request = {
    id: `${PREFIX[seed.board]}${seed.number}`,
    boardId: seed.board,
    number: seed.number,
    title: seed.title,
    summary: seed.title,
    description: seed.text ?? '',
    stage: seed.stage,
    resolution: seed.stage === 'done' ? (seed.resolution ?? 'resolved') : undefined,
    type: seed.type,
    priority: seed.priority ?? 'medium',
    fields: seed.fields ?? {},
    requesterId: seed.from,
    ownerId: seed.owner,
    stageSince: staged,
    lastVoice: voiced?.voice ?? 'requester',
    lastVoiceAt: voiced?.at ?? at(0),
    createdAt: at(0),
    updatedAt: last,
    closedAt: seed.stage === 'done' ? staged : undefined,
  }
  saveImportedRequest(request, [
    {
      kind: 'created',
      at: at(0),
      actorId: seed.from,
      voice: 'requester',
      origin: 'slack',
      data: { title: seed.title },
    },
    ...steps,
  ])
  return request
}

const says = (at: string, actorId: string | undefined, voice: Step['voice'], text: string): Step => ({
  kind: 'message',
  at,
  actorId,
  voice,
  origin: voice === 'agent' ? 'agent' : voice === 'team' ? 'board' : 'slack',
  data: { text, attachments: [] },
})
const moves = (at: string, to: Stage, actorId?: string, resolution?: Resolution): Step => ({
  kind: 'stage_changed',
  at,
  actorId,
  origin: actorId ? 'board' : 'agent',
  data: { to, resolution },
})
const takes = (at: string, ownerId: string): Step => ({
  kind: 'owner_changed',
  at,
  origin: 'system',
  data: { to: ownerId },
})
const notes = (at: string, text: string, actorId?: string): Step => ({
  kind: 'internal_note',
  at,
  actorId,
  origin: actorId ? 'board' : 'agent',
  data: { text },
})

export function menuRequest(team: Team): Seed {
  return {
    board: 'tech',
    number: 148,
    title: "Harbor still shows yesterday's menu",
    text: "The order page still shows yesterday's menu in Harbor. People are asking for soup we don't have.",
    from: team.nora,
    owner: team.sam,
    stage: 'investigating',
    type: 'bug',
    priority: 'high',
    fields: { product: 'website', store: 'Harbor' },
    ago: 9 * MINUTE,
    steps: (at) => [
      moves(at(0.3), 'investigating'),
      says(at(0.5), undefined, 'agent', "Thanks, Nora. I'm checking what Harbor received this morning."),
      notes(
        at(2),
        "Today's menu went out at 6:02 and reached 11 of 12 stores. Harbor was offline at that minute and kept the old copy. Sending the menu to Harbor again fixes it.",
      ),
      takes(at(2.2), team.sam),
    ],
  }
}

export function askToSendMenu(): void {
  requestApproval({
    requestId: MENU_REQUEST,
    title: "Send today's menu to Harbor again",
    text: 'It replaces the old copy on the order page of one store. The other 11 stores do not change.',
    approveLabel: 'Send it',
    requestedBy: AGENT,
  })
}

export function seedRequests(team: Team, now: number): void {
  const seeds: Seed[] = [
    {
      board: 'tech',
      number: 147,
      title: 'Can the till print a gift receipt?',
      from: team.maya,
      stage: 'new',
      type: 'question',
      fields: { product: 'till', store: 'Old Town' },
      ago: 40 * MINUTE,
    },
    {
      board: 'tech',
      number: 146,
      title: 'Add oat milk to the stock list',
      from: team.tom,
      stage: 'new',
      type: 'request',
      priority: 'low',
      fields: { product: 'stock', store: 'All stores' },
      ago: 3 * HOUR,
    },
    {
      board: 'tech',
      number: 145,
      title: 'Card reader asks for the PIN twice',
      text: 'It started today, only on the till next to the door.',
      from: team.maya,
      owner: team.priya,
      stage: 'investigating',
      type: 'bug',
      priority: 'high',
      fields: { product: 'till', store: 'Old Town' },
      ago: 5 * HOUR,
      steps: (at) => [
        takes(at(12), team.priya),
        moves(at(13), 'investigating', team.priya),
        says(at(15), team.priya, 'team', 'Does it happen with every card, or only with contactless?'),
        says(at(31), team.maya, 'requester', 'Only contactless, above 50.'),
      ],
    },
    {
      board: 'tech',
      number: 143,
      title: 'Opening hours are wrong on the website',
      from: team.nora,
      owner: team.sam,
      stage: 'doing',
      type: 'bug',
      fields: { product: 'website', store: 'Harbor' },
      ago: 1 * DAY,
      steps: (at) => [takes(at(20), team.sam), moves(at(25), 'doing', team.sam)],
    },
    {
      board: 'tech',
      number: 140,
      title: 'Count the pastries by box, not by piece',
      from: team.tom,
      owner: team.priya,
      stage: 'doing',
      type: 'request',
      fields: { product: 'stock', store: 'Bakery' },
      ago: 3 * DAY,
      steps: (at) => [takes(at(60), team.priya), moves(at(90), 'doing', team.priya)],
    },
    {
      board: 'tech',
      number: 138,
      title: 'Loyalty points missing after an online order',
      from: team.maya,
      owner: team.sam,
      stage: 'waiting_requester',
      type: 'bug',
      fields: { product: 'website', store: 'Old Town' },
      ago: 4 * DAY,
      steps: (at) => [
        takes(at(30), team.sam),
        says(at(45), team.sam, 'team', 'The points are back. Can you check with the customer?'),
        moves(at(46), 'waiting_requester', team.sam),
      ],
    },
    {
      board: 'tech',
      number: 144,
      title: 'New hire needs the stock app',
      from: team.ines,
      owner: team.priya,
      stage: 'done',
      type: 'request',
      fields: { product: 'stock', store: 'Riverside' },
      ago: 1 * DAY,
      steps: (at) => [
        says(at(1), undefined, 'agent', 'Access is ready. The invitation is in the inbox of the new hire.'),
        moves(at(2), 'done'),
      ],
    },
    {
      board: 'tech',
      number: 142,
      title: 'Till froze during the lunch rush',
      from: team.nora,
      owner: team.sam,
      stage: 'done',
      type: 'bug',
      fields: { product: 'till', store: 'Harbor' },
      ago: 2 * DAY,
      steps: (at) => [takes(at(4), team.sam), moves(at(50), 'done', team.sam)],
    },
    {
      board: 'repairs',
      number: 62,
      title: 'The dishwasher stops halfway',
      from: team.nora,
      stage: 'new',
      type: 'machine',
      priority: 'high',
      fields: { store: 'Harbor' },
      ago: 2 * HOUR,
    },
    {
      board: 'repairs',
      number: 60,
      title: 'Front door does not lock well',
      from: team.maya,
      owner: team.tom,
      stage: 'investigating',
      type: 'building',
      fields: { store: 'Old Town' },
      ago: 1 * DAY,
      steps: (at) => [takes(at(15), team.tom), moves(at(16), 'investigating', team.tom)],
    },
    {
      board: 'repairs',
      number: 59,
      title: 'Oven light is out',
      from: team.leo,
      owner: team.tom,
      stage: 'waiting_requester',
      type: 'machine',
      fields: { store: 'Bakery' },
      ago: 2 * DAY,
      steps: (at) => [
        takes(at(15), team.tom),
        says(at(20), team.tom, 'team', 'The electrician can come at 7 or at 15. Which one?'),
        moves(at(21), 'waiting_requester', team.tom),
      ],
    },
    {
      board: 'repairs',
      number: 57,
      title: 'Espresso machine loses pressure',
      from: team.maya,
      owner: team.tom,
      stage: 'doing',
      type: 'machine',
      priority: 'high',
      fields: { store: 'Old Town' },
      ago: 3 * DAY,
      steps: (at) => [takes(at(9), team.tom), moves(at(200), 'doing', team.tom)],
    },
    {
      board: 'repairs',
      number: 55,
      title: 'Leak under the sink',
      from: team.nora,
      owner: team.tom,
      stage: 'done',
      type: 'building',
      fields: { store: 'Harbor' },
      ago: 5 * DAY,
      steps: (at) => [takes(at(5), team.tom), moves(at(300), 'done', team.tom)],
    },
    {
      board: 'people',
      number: 27,
      title: 'Two weeks off in July',
      from: team.maya,
      owner: team.ines,
      stage: 'investigating',
      type: 'time-off',
      ago: 6 * HOUR,
      steps: (at) => [takes(at(10), team.ines), moves(at(11), 'investigating', team.ines)],
    },
    {
      board: 'people',
      number: 26,
      title: 'Moving to part time',
      from: team.leo,
      owner: team.ines,
      stage: 'waiting_requester',
      type: 'contract',
      ago: 2 * DAY,
      steps: (at) => [takes(at(10), team.ines), moves(at(40), 'waiting_requester', team.ines)],
    },
  ]
  for (const seed of seeds) seedRequest(seed, now)
}

export function seedMenuRequest(team: Team, now: number): void {
  seedRequest(menuRequest(team), now)
  askToSendMenu()
}

export function seedInitiative(team: Team, now: number): void {
  const day = (offset: number) => new Date(now + offset * DAY).toISOString().slice(0, 10)
  const week = (offset: number) => weekOf(day(offset * 7))
  const initiative = createInitiative({
    name: 'Order ahead',
    description: 'People order on the phone and pick it up without a line, in every store.',
    startsOn: week(-1),
    endsOn: day(27),
    createdBy: team.sam,
  }).id
  const page = addStream(initiative, { name: 'Order page', goal: 'Order in under a minute' }).id
  const till = addStream(initiative, { name: 'Till', goal: 'The order prints by itself' }).id
  const stores = addStream(initiative, { name: 'Stores', goal: 'Every store ready on the same day' }).id
  const task = (
    title: string,
    streamId: string,
    ownerId: string | undefined,
    weekOffset: number,
    status: TaskStatus,
    size = 'M',
  ) =>
    createTask({ initiativeId: initiative, title, streamId, ownerId, week: week(weekOffset), status, size })
  task('Menu by store', page, team.sam, -1, 'done')
  task('Pay with a saved card', page, team.priya, -1, 'done', 'L')
  const menu = task('Menu updates in every store', page, team.sam, 0, 'doing')
  task('Print the order in the kitchen', till, team.priya, 0, 'doing')
  task('Pick-up shelf and signs', stores, team.leo, 0, 'todo', 'S')
  task('Pick a time to collect', page, team.leo, 1, 'todo')
  task('Refund from the till', till, team.priya, 1, 'todo')
  task('Train the first two stores', stores, team.sam, 1, 'todo')
  task('Tell the regulars', stores, undefined, 2, 'todo', 'S')
  task('Open in every store', stores, team.sam, 2, 'todo', 'L')
  linkRequest(menu.id, 'REQ-143')
  createMilestone({
    initiativeId: initiative,
    title: 'First two stores live',
    dueOn: day(12),
    ownerId: team.sam,
    status: 'on_track',
  })
}
