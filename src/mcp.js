import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { tools } from '../desktop.js'
import { watchOptions } from './frames.js'

export function contentFor({ data, ...state }) {
  const content = [{ type: 'text', text: JSON.stringify(state) }]
  if (data) content.push({ type: 'image', mimeType: 'image/png', data })
  return content
}

export async function serve(run, version, signal) {
  const server = new McpServer({ name: 'deskpilot-local', version })
  const closed = new AbortController()
  const combined = (extra) => AbortSignal.any([closed.signal, signal, extra.signal])
  for (const [name, [description, inputSchema]] of Object.entries(tools)) {
    if (run.mode === 'observe' && name !== 'screenshot') continue
    server.registerTool(
      name,
      { description: run.mode + ' | ' + description, inputSchema },
      async (args, extra) => {
        const shot = await run(name, args, combined(extra))
        return { content: contentFor(shot) }
      },
    )
  }
  server.registerTool(
    'watch',
    {
      description:
        run.mode +
        ' | Observe 1–6 frames. First PNG is full. A patch PNG replaces its rect on the prior frame. Same means unchanged.',
      inputSchema: watchOptions,
    },
    async (args, extra) => {
      const content = []
      let bytes = 0
      for await (const frame of run.frames(args, combined(extra))) {
        bytes += frame.data?.length ?? 0
        if (bytes > 16 * 1024 * 1024) throw Error('Watch response too large. Use frames CLI.')
        content.push(...contentFor(frame))
      }
      return { content }
    },
  )
  const transport = new StdioServerTransport()
  server.server.onclose = () => closed.abort()
  signal.addEventListener('abort', () => server.close(), { once: true })
  process.stdin.once('end', () => {
    closed.abort()
    void server.close()
  })
  await server.connect(transport)
}
