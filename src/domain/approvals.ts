import { randomUUID } from 'node:crypto'
import { database, transaction } from '../db/database.js'
import { type ApprovalStatus, approvalDecision, approvalStatus } from './approval-status.js'
import { getBoard } from './boards.js'
import { emitRequestEvent } from './events.js'
import { getRequest, insertActivity, listActivities, patchActivityData } from './requests.js'
import type { Activity, Attachment, Request } from './types.js'

export type ApprovalDecision = 'approved' | 'declined'

export type ApprovalSubject = Record<string, string | number | boolean>

export interface ApprovalPicture {
  file: string
  label: string
}

export interface ApprovalCardPlace {
  channel: string
  ts: string
}

export interface Approval {
  approvalId: string
  requestId: string
  status: ApprovalStatus
  title: string
  text: string
  linkUrl?: string
  linkLabel?: string
  approveLabel?: string
  pictures?: ApprovalPicture[]
  attachments?: Attachment[]
  missingPictures?: string[]
  sentAt?: string
  card?: ApprovalCardPlace
  subject?: ApprovalSubject
  requestedBy: string
  approverId: string
  requestedAt: string
  decidedBy?: string
  decidedAt?: string
}

export class ApprovalError extends Error {}

export function mayApprove(boardId: string, personId: string | undefined): boolean {
  if (!personId) return false
  const settings = getBoard(boardId)?.settings
  if (!settings) return false
  const rotation = (settings.rotation ?? []).some((member) => member.personId === personId)
  const typeOwner = (settings.types ?? []).some((type) => type.ownerId === personId)
  return rotation || typeOwner || (settings.rules?.operators ?? []).includes(personId)
}

function text(data: Record<string, unknown>, key: string): string | undefined {
  const value = data[key]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function list<T>(data: Record<string, unknown>, key: string): T[] | undefined {
  const value = data[key]
  return Array.isArray(value) && value.length > 0 ? (value as T[]) : undefined
}

function fromActivities(requestId: string, approvalId: string, activities: Activity[]): Approval | undefined {
  const requested = activities.find(
    (activity) => activity.kind === 'approval_requested' && activity.data.approvalId === approvalId,
  )
  if (!requested) return undefined
  const decided = approvalDecision(approvalId, activities)
  return {
    approvalId,
    requestId,
    status: approvalStatus(requested, activities),
    title: text(requested.data, 'title') ?? '',
    text: text(requested.data, 'text') ?? '',
    linkUrl: text(requested.data, 'linkUrl'),
    linkLabel: text(requested.data, 'linkLabel'),
    approveLabel: text(requested.data, 'approveLabel'),
    pictures: list<ApprovalPicture>(requested.data, 'pictures'),
    attachments: list<Attachment>(requested.data, 'attachments'),
    missingPictures: list<string>(requested.data, 'missingPictures'),
    sentAt: text(requested.data, 'sentAt'),
    card: requested.data.card as ApprovalCardPlace | undefined,
    subject: requested.data.subject as ApprovalSubject | undefined,
    requestedBy: text(requested.data, 'requestedBy') ?? '',
    approverId: text(requested.data, 'approverId') ?? '',
    requestedAt: requested.at,
    decidedBy: decided?.actorId,
    decidedAt: decided?.at,
  }
}

export function findApproval(requestId: string, approvalId: string): Approval | undefined {
  return fromActivities(requestId, approvalId, listActivities(requestId))
}

export function requestApproval(input: {
  requestId: string
  title: string
  text: string
  linkUrl?: string
  linkLabel?: string
  approveLabel?: string
  pictures?: ApprovalPicture[]
  subject?: ApprovalSubject
  requestedBy: string
}): Approval {
  const request = getRequest(input.requestId)
  if (!request) throw new ApprovalError(`request not found: ${input.requestId}`)
  if (request.stage === 'done') throw new ApprovalError(`request ${request.id} is closed`)
  if (!request.ownerId || !mayApprove(request.boardId, request.ownerId)) {
    throw new ApprovalError(`request ${request.id} has no owner on the board team`)
  }
  const approvalId = randomUUID()
  const activity = insertActivity({
    requestId: request.id,
    kind: 'approval_requested',
    at: new Date().toISOString(),
    origin: 'api',
    data: {
      approvalId,
      title: input.title,
      text: input.text,
      linkUrl: input.linkUrl,
      linkLabel: input.linkLabel,
      approveLabel: input.approveLabel,
      ...(input.pictures?.length ? { pictures: input.pictures } : {}),
      subject: input.subject,
      requestedBy: input.requestedBy,
      approverId: request.ownerId,
    },
  })
  if (!activity) throw new ApprovalError('the approval could not be recorded')
  return findApproval(request.id, approvalId) as Approval
}

export function waitsForPictures(approval: Approval): boolean {
  return approval.status === 'pending' && approval.pictures !== undefined && approval.sentAt === undefined
}

export function approvalsWaitingForPictures(requestId: string): Approval[] {
  const activities = listActivities(requestId)
  return activities
    .filter((activity) => activity.kind === 'approval_requested')
    .flatMap((activity) => {
      const approval = fromActivities(requestId, text(activity.data, 'approvalId') ?? '', activities)
      return approval && waitsForPictures(approval) ? [approval] : []
    })
}

export function requestsWithApprovalsSince(since: Date, until: Date): string[] {
  const rows = database()
    .prepare(
      "SELECT DISTINCT request_id FROM activities WHERE kind = 'approval_requested' AND at >= ? AND at <= ?",
    )
    .all(since.toISOString(), until.toISOString()) as unknown as { request_id: string }[]
  return rows.map((row) => row.request_id)
}

function requestedActivity(approval: Pick<Approval, 'requestId' | 'approvalId'>): Activity | undefined {
  return listActivities(approval.requestId).find(
    (activity) => activity.kind === 'approval_requested' && activity.data.approvalId === approval.approvalId,
  )
}

export function setApprovalPictures(
  approval: Approval,
  pictures: { attachments: Attachment[]; missing: string[] },
): Approval {
  const activity = requestedActivity(approval)
  if (activity) {
    patchActivityData(activity.id, {
      attachments: pictures.attachments,
      ...(pictures.missing.length > 0 ? { missingPictures: pictures.missing } : {}),
    })
  }
  return findApproval(approval.requestId, approval.approvalId) ?? approval
}

export function markApprovalSent(approval: Approval, now: Date = new Date()): void {
  const activity = requestedActivity(approval)
  if (activity) patchActivityData(activity.id, { sentAt: now.toISOString() })
}

export function rememberApprovalCard(
  approval: Pick<Approval, 'requestId' | 'approvalId'>,
  card: ApprovalCardPlace,
): void {
  const activity = requestedActivity(approval)
  if (activity) patchActivityData(activity.id, { card })
}

export function wasReturnedBefore(approval: Approval): boolean {
  const activities = listActivities(approval.requestId)
  const at = activities.findIndex(
    (activity) => activity.kind === 'approval_requested' && activity.data.approvalId === approval.approvalId,
  )
  const settled = activities.slice(0, at).filter((activity) => activity.kind === 'approval_decided')
  return settled.at(-1)?.data.decision === 'returned'
}

export function returnApproval(approval: Approval, missing: string[], now: Date = new Date()): void {
  const request = getRequest(approval.requestId)
  if (!request) return
  const activity = insertActivity({
    requestId: request.id,
    kind: 'approval_decided',
    at: now.toISOString(),
    origin: 'system',
    data: {
      approvalId: approval.approvalId,
      decision: 'returned',
      title: approval.title,
      subject: approval.subject,
      missing,
    },
  })
  if (activity) emitRequestEvent({ name: 'request.approval_decided', request, activity })
}

export type DecisionResult =
  | { result: 'decided'; approval: Approval; request: Request; activity: Activity }
  | { result: 'not_found' }
  | { result: 'closed'; requestId: string }
  | { result: 'already_decided'; approval: Approval }
  | { result: 'not_allowed'; approval: Approval }

export function decideApproval(input: {
  requestId: string
  approvalId: string
  actorId: string | undefined
  decision: ApprovalDecision
  origin?: 'slack' | 'board'
  now?: Date
}): DecisionResult {
  const outcome = transaction(database(), (): DecisionResult => {
    const request = getRequest(input.requestId)
    const approval = request ? findApproval(request.id, input.approvalId) : undefined
    if (!request || !approval) return { result: 'not_found' }
    if (approval.status !== 'pending') return { result: 'already_decided', approval }
    if (request.stage === 'done') return { result: 'closed', requestId: request.id }
    if (input.actorId !== approval.approverId || !mayApprove(request.boardId, input.actorId)) {
      return { result: 'not_allowed', approval }
    }
    const activity = insertActivity({
      requestId: request.id,
      kind: 'approval_decided',
      at: (input.now ?? new Date()).toISOString(),
      actorId: input.actorId,
      voice: 'team',
      origin: input.origin ?? 'slack',
      data: {
        approvalId: approval.approvalId,
        decision: input.decision,
        title: approval.title,
        subject: approval.subject,
      },
    })
    if (!activity) return { result: 'already_decided', approval }
    return {
      result: 'decided',
      approval: findApproval(request.id, approval.approvalId) as Approval,
      request,
      activity,
    }
  })
  if (outcome.result === 'decided') {
    emitRequestEvent({
      name: 'request.approval_decided',
      request: outcome.request,
      activity: outcome.activity,
      actorId: input.actorId,
    })
  }
  return outcome
}
