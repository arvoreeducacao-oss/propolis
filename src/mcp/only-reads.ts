import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import type { ApiToken } from '../domain/api-tokens.js'

export function onlyReads(token: ApiToken): { annotations?: ToolAnnotations } {
  return token.personId ? { annotations: { readOnlyHint: true } } : {}
}

export function keepOnlyReads(server: McpServer): void {
  const register = server.registerTool.bind(server)
  const registerReading: McpServer['registerTool'] = (name, config, callback) => {
    const tool = register(name, config, callback)
    if (config.annotations?.readOnlyHint !== true) tool.remove()
    return tool
  }
  server.registerTool = registerReading
}
