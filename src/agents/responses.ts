import { z } from 'zod'
import { database } from '../db/database.js'
import type { BoardAgent } from '../domain/types.js'
import { readSecretEnv } from '../secret-env.js'
import { responsesUrl } from './dispatcher.js'

export const RESPONSE_MARK = 'response:'

const COMPLETED_MARK = `${RESPONSE_MARK}response.completed:`
const RESPONSE_TIMEOUT_MS = 10_000

const responseSchema = z.object({
  id: z.string(),
  status: z.string(),
  created_at: z.number().nullish(),
  output: z
    .array(
      z
        .object({
          type: z.string(),
          content: z
            .array(z.object({ type: z.string(), text: z.string().optional() }).passthrough())
            .optional(),
        })
        .passthrough(),
    )
    .nullish(),
  error: z.object({ message: z.string().nullish() }).passthrough().nullish(),
  metadata: z.record(z.string(), z.string()).nullish(),
})

export type AgentResponse = z.infer<typeof responseSchema>

export async function readResponse(
  agent: BoardAgent,
  responseId: string,
  fetchImpl: typeof fetch,
): Promise<AgentResponse | undefined> {
  const url = `${responsesUrl(agent.endpoint)}/${encodeURIComponent(responseId)}`
  const token = readSecretEnv('agent', agent.tokenEnv)
  try {
    const answer = await fetchImpl(url, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      redirect: 'error',
      signal: AbortSignal.timeout(RESPONSE_TIMEOUT_MS),
    })
    if (!answer.ok) return undefined
    const parsed = responseSchema.safeParse(await answer.json())
    return parsed.success && parsed.data.id === responseId ? parsed.data : undefined
  } catch {
    return undefined
  }
}

export function completedResponses(requestId: string, limit: number): string[] {
  const rows = database()
    .prepare('SELECT rule FROM rule_marks WHERE request_id = ? AND rule LIKE ? ORDER BY at DESC LIMIT ?')
    .all(requestId, `${COMPLETED_MARK}%`, limit) as unknown as { rule: string }[]
  return rows.map((row) => row.rule.slice(COMPLETED_MARK.length))
}
