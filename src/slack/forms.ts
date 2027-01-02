import { isDateValue } from '../domain/dates.js'
import { fold, selectValue } from '../domain/field-options.js'
import { fieldApplies, MAX_FIELD_LENGTH } from '../domain/field-rules.js'
import type { Board, Priority, SlackForm } from '../domain/types.js'
import { extractMentionIds, isAcceptedBotPost, type SlackMessageEvent, titleFromText } from './text.js'

export type FormValues = ReadonlyMap<string, string>

export interface FormRequest {
  title?: string
  type?: string
  priority?: Priority
  fields: Record<string, string>
}

export interface FormResolvers {
  personId(slackUserId: string): Promise<string>
  plainText(text: string): Promise<string>
}

const EMOJI = /:[a-z0-9_+'-]+:/gi

export function slackFormOf(board: Board | undefined, event: SlackMessageEvent): SlackForm | undefined {
  return board?.settings.inputs.slackForms?.find((form) => isAcceptedBotPost(event, form.botIds))
}

export function acceptedBotIds(board: Board | undefined): string[] {
  const inputs = board?.settings.inputs
  return [...(inputs?.slackBotUserIds ?? []), ...(inputs?.slackForms ?? []).flatMap((form) => form.botIds)]
}

function labelsOf(form: SlackForm): string[] {
  return [
    ...(form.labels ?? []),
    ...(form.requester ? [form.requester] : []),
    ...(form.title ?? []),
    ...(form.type ? [form.type] : []),
    ...(form.priority ? [form.priority.label] : []),
    ...Object.values(form.fields ?? {}),
  ]
}

export function readForm(form: SlackForm, text: string): FormValues {
  const known = new Map(labelsOf(form).map((label) => [fold(label), label]))
  const collected = new Map<string, string[]>()
  let current: string[] | undefined
  let reachedOwnLine = false
  const start = (label: string | undefined, rest: string[]): boolean => {
    if (!label || collected.has(label)) return false
    current = rest
    collected.set(label, current)
    return true
  }
  for (const line of text.split('\n')) {
    const ownLine = /^\s*\*([^*]+?):?\*\s*$/.exec(line)
    if (ownLine && start(known.get(fold(ownLine[1] as string)), [])) {
      reachedOwnLine = true
      continue
    }
    const inline = reachedOwnLine ? null : /^\s*\*?([^*:]+?)\*?:\*?(?:\s+(.*))?$/.exec(line)
    if (inline && start(known.get(fold(inline[1] as string)), [inline[2] ?? ''])) continue
    current?.push(line)
  }
  const values = new Map<string, string>()
  for (const [label, lines] of collected) {
    const value = lines.join('\n').trim()
    if (value.length > 0) values.set(label, value)
  }
  return values
}

function choice(raw: string): string {
  return raw.replace(EMOJI, ' ').replace(/\s+/g, ' ').trim()
}

function typeOf(board: Board, raw: string | undefined): string | undefined {
  if (!raw) return undefined
  for (const part of [raw, ...raw.split(/[,\n]/)]) {
    const wanted = fold(choice(part))
    const type = board.settings.types.find(({ key, label }) => fold(key) === wanted || fold(label) === wanted)
    if (type) return type.key
  }
  return undefined
}

function priorityOf(form: SlackForm, values: FormValues): Priority | undefined {
  const raw = form.priority && values.get(form.priority.label)
  if (!form.priority || !raw) return undefined
  const wanted = fold(choice(raw))
  return Object.entries(form.priority.values).find(([label]) => fold(label) === wanted)?.[1]
}

async function fieldsOf(
  board: Board,
  form: SlackForm,
  values: FormValues,
  type: string | undefined,
  resolvers: FormResolvers,
): Promise<Record<string, string>> {
  const definitions = board.settings.fields
  const found: Record<string, string> = {}
  for (const [key, label] of Object.entries(form.fields ?? {})) {
    const definition = definitions.find((field) => field.key === key)
    const raw = values.get(label)
    if (!definition || !raw) continue
    if (definition.kind === 'person') {
      const mentioned = extractMentionIds(raw)[0]
      if (mentioned) found[key] = await resolvers.personId(mentioned)
      continue
    }
    if (definition.kind === 'select') {
      const option = selectValue(definition, choice(raw))
      if (option) found[key] = option
      continue
    }
    const text = (await resolvers.plainText(raw)).slice(0, MAX_FIELD_LENGTH)
    if (definition.kind === 'text' || (definition.kind === 'date' && isDateValue(text))) found[key] = text
  }
  return Object.fromEntries(
    Object.entries(found).filter(([key]) => {
      const definition = definitions.find((field) => field.key === key)
      return definition !== undefined && fieldApplies(definition, definitions, type, found)
    }),
  )
}

export function formRequester(form: SlackForm, values: FormValues): string | undefined {
  const raw = form.requester && values.get(form.requester)
  return raw ? extractMentionIds(raw)[0] : undefined
}

export async function formRequest(
  board: Board,
  form: SlackForm,
  values: FormValues,
  resolvers: FormResolvers,
): Promise<FormRequest> {
  const type = typeOf(board, form.type && values.get(form.type))
  const titleParts: string[] = []
  for (const label of form.title ?? []) {
    const raw = values.get(label)
    const first = raw ? titleFromText(await resolvers.plainText(choice(raw)), '') : ''
    if (first) titleParts.push(first)
  }
  return {
    title: titleParts.length > 0 ? titleFromText(titleParts.join(' · '), '') : undefined,
    type,
    priority: priorityOf(form, values),
    fields: await fieldsOf(board, form, values, type, resolvers),
  }
}
