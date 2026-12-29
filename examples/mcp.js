import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'

const client = new Client({ name: 'deskpilot-example', version: '1.0.0' })
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../index.js', import.meta.url)), 'serve', 'demo'],
})
async function call(name, args = {}) {
  const { content, isError } = await client.callTool({ name, arguments: args })
  if (isError) throw Error(content[0]?.text ?? 'Tool failed')
  const state = JSON.parse(content[0].text)
  console.log(name, state)
  return { state, image: content.find((item) => item.type === 'image') }
}
try {
  await client.connect(transport)
  console.log(
    'Tools:',
    (await client.listTools()).tools.map((tool) => tool.name),
  )
  const { state, image } = await call('screenshot')
  if (image?.mimeType !== 'image/png') throw Error('Expected a PNG')
  // For a vision agent, pass image.data and the physical dimensions to its
  // model. This example knows the location of the simulated field.
  await call('click', { x: state.width / 2, y: state.height / 2 })
  await call('type_text', { text: 'Hello 世界!' })
  await call('press', { key: 'Backspace' })
  const final = await call('screenshot')
  if (final.state.value !== 'Hello 世界') throw Error('Verification failed')
} finally {
  await client.close()
}
