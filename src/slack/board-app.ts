import { getBoard, listBoards } from '../domain/boards.js'
import { readSecretEnv } from '../secret-env.js'

export function boardBotToken(boardId: string): string | undefined {
  return readSecretEnv('slack', getBoard(boardId)?.settings.inputs.slackApp?.botTokenEnv)
}

export function boardRelaySecret(boardId: string): string | undefined {
  return readSecretEnv('slack', getBoard(boardId)?.settings.inputs.slackApp?.relaySecretEnv)
}

export interface HostedBoardApp {
  boardIds: string[]
  botToken: string
  appToken: string
}

export function hostedBoardApps(): HostedBoardApp[] {
  const boards = listBoards().filter((board) => !board.settings.inputs.slackApp?.relaySecretEnv)
  const hosted = new Map<string, HostedBoardApp>()
  for (const board of boards) {
    const botToken = boardBotToken(board.id)
    const appToken = readSecretEnv('slack', board.settings.inputs.slackApp?.appTokenEnv)
    if (botToken && appToken && !hosted.has(botToken)) {
      hosted.set(botToken, { boardIds: [board.id], botToken, appToken })
    }
  }
  for (const board of boards) {
    const app = hosted.get(boardBotToken(board.id) ?? '')
    if (app && !app.boardIds.includes(board.id)) app.boardIds.push(board.id)
  }
  return [...hosted.values()]
}
