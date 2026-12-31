import { addMessage, changeStage, getRequestOrThrow } from '../../src/domain/requests.js'
import type { RequestEvent } from '../../src/domain/types.js'
import { MENU_REQUEST } from './data.js'

function reply(requestId: string, text: string): void {
  addMessage({ requestId, text, voice: 'agent', origin: 'agent' })
}

export function answerAsAgent({ name, request, activity }: RequestEvent): void {
  if (request.boardId !== 'tech') return
  if (name === 'request.created') {
    changeStage({ requestId: request.id, stage: 'investigating', origin: 'agent' })
    reply(
      request.id,
      'This is the demo, so I only have a ready-made answer. Connect your own agent to get a real one.',
    )
  }
  if (name === 'request.approval_decided' && request.id === MENU_REQUEST) {
    if (activity?.data.decision !== 'approved') {
      reply(request.id, 'Okay, I left it as it is.')
      return
    }
    reply(request.id, "Done. Harbor shows today's menu now. Reload the page if the old one is still open.")
    if (getRequestOrThrow(request.id).stage !== 'done')
      changeStage({ requestId: request.id, stage: 'done', resolution: 'resolved', origin: 'agent' })
  }
}
