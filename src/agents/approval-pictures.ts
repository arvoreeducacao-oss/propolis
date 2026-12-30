import {
  type Approval,
  approvalsWaitingForPictures,
  markApprovalSent,
  requestsWithApprovalsSince,
  returnApproval,
  setApprovalPictures,
  wasReturnedBefore,
} from '../domain/approvals.js'
import { getBoard } from '../domain/boards.js'
import { getRequest } from '../domain/requests.js'
import type { BoardAgent } from '../domain/types.js'
import { notifier, sendApproval, type ThreadFile } from '../notify.js'
import { mediaType } from './attachments.js'
import { agentFetch } from './endpoint-guard.js'
import { downloadOutputFile, type FileCitation, fileCitations } from './output-files.js'
import { completedResponses, readResponse } from './responses.js'

const LOOK_BACK_TURNS = 10
const TURN_LIMIT_MS = 40 * 60_000
const GIVE_UP_MS = 24 * 60 * 60_000

const SLACK_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif'])

const sending = new Set<string>()

interface SendInput {
  agent: BoardAgent
  requestId: string
  fetchImpl?: typeof fetch
}

interface SavedFile {
  responseId: string
  citation: FileCitation
}

export function isPictureName(name: string): boolean {
  return SLACK_IMAGE_TYPES.has(mediaType({ name, url: '' }))
}

async function latestFiles(
  input: SendInput,
  names: Set<string>,
  fetchImpl: typeof fetch,
): Promise<Map<string, SavedFile>> {
  const found = new Map<string, SavedFile>()
  for (const responseId of completedResponses(input.requestId, LOOK_BACK_TURNS)) {
    if (found.size === names.size) break
    const response = await readResponse(input.agent, responseId, fetchImpl)
    if (!response) throw new Error(`could not read the response ${responseId}`)
    for (const citation of fileCitations(response.output)) {
      if (names.has(citation.filename) && !found.has(citation.filename)) {
        found.set(citation.filename, { responseId, citation })
      }
    }
  }
  return found
}

async function sendOne(input: SendInput, approval: Approval, fetchImpl: typeof fetch): Promise<void> {
  const wanted = approval.pictures ?? []
  const files = await latestFiles(input, new Set(wanted.map(({ file }) => file)), fetchImpl)
  const pictures: ThreadFile[] = []
  const missing: { file: string; label: string }[] = []
  for (const picture of wanted) {
    const saved = files.get(picture.file)
    const data = saved && (await downloadOutputFile(input.agent, saved.responseId, saved.citation, fetchImpl))
    if (data) pictures.push({ name: picture.file, data })
    else missing.push(picture)
  }
  if (missing.length > 0 && !wasReturnedBefore(approval)) {
    returnApproval(
      approval,
      missing.map(({ file }) => file),
    )
    return
  }
  const upload = notifier().uploadApprovalPictures
  const uploaded = pictures.length > 0 && upload ? await upload.call(notifier(), approval, pictures) : []
  if (uploaded.length < pictures.length) throw new Error('could not upload the pictures of the approval')
  const labels = wanted.filter((picture) => !missing.includes(picture)).map(({ label }) => label)
  const ready = setApprovalPictures(approval, {
    attachments: uploaded.map((file, index) => ({
      ...file,
      name: labels[index] ?? file.name,
      mimetype: file.mimetype ?? mediaType(file),
    })),
    missing: missing.map(({ label }) => label),
  })
  if (await sendApproval(ready.approverId, ready)) markApprovalSent(ready)
}

export async function sendWaitingApprovals(input: SendInput): Promise<void> {
  const fetchImpl = input.fetchImpl ?? agentFetch
  for (const approval of approvalsWaitingForPictures(input.requestId)) {
    if (sending.has(approval.approvalId)) continue
    sending.add(approval.approvalId)
    try {
      await sendOne(input, approval, fetchImpl)
    } catch (error) {
      console.error(
        `could not send the approval ${approval.approvalId} with its pictures`,
        error instanceof Error ? error.message : error,
      )
    } finally {
      sending.delete(approval.approvalId)
    }
  }
}

export async function sweepWaitingApprovals(now: Date, fetchImpl?: typeof fetch): Promise<void> {
  const requestIds = requestsWithApprovalsSince(
    new Date(now.getTime() - GIVE_UP_MS),
    new Date(now.getTime() - TURN_LIMIT_MS),
  )
  for (const requestId of requestIds) {
    const request = getRequest(requestId)
    const agent = request && getBoard(request.boardId)?.settings.agent
    if (!agent || request.stage === 'done') continue
    await sendWaitingApprovals({ agent, requestId, ...(fetchImpl ? { fetchImpl } : {}) })
  }
}
