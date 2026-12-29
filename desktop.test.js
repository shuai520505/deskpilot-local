import test from 'node:test'
import assert from 'node:assert/strict'
import { checkHelper, helperEnvironment } from './src/platform.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import png from 'pngjs'
import { desktop } from './desktop.js'

async function connect(t, mode) {
  const client = new Client({ name: 'smoke-test', version: '1' })
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: ['index.js', 'serve', mode] }),
  )
  t.after(() => client.close())
  return client
}

test('MCP demo round trip', async (t) => {
  const c = await connect(t, 'demo')
  const call = (name, args = {}) => c.callTool({ name, arguments: args })
  const frame = (await call('screenshot')).content[1]
  assert.equal(frame.mimeType, 'image/png')
  assert.equal(png.PNG.sync.read(Buffer.from(frame.data, 'base64')).width, 480)
  assert.equal((await call('type_text', { text: 'abc' })).isError, true)
  await call('click', { x: 200, y: 120 })
  await call('type_text', { text: '你好🌍' })
  const state = await call('press', { key: 'Backspace' })
  assert.equal(JSON.parse(state.content[0].text).value, '你好')
  assert.equal((await call('click', { x: 480, y: 0 })).isError, true)
})
test('MCP watch sends one PNG for an unchanged sequence', async (t) => {
  const c = await connect(t, 'demo')
  const result = await c.callTool({ name: 'watch', arguments: { frames: 3, fps: 10 } })
  assert.equal(result.content.filter((v) => v.type === 'image').length, 1)
  assert.deepEqual(
    result.content.filter((v) => v.type === 'text').map((v) => JSON.parse(v.text).kind),
    ['full', 'same', 'same'],
  )
})

test('observe exposes only read tools', async (t) => {
  const c = await connect(t, 'observe')
  assert.deepEqual(
    (await c.listTools()).tools.map((x) => x.name),
    ['screenshot', 'watch'],
  )
  await assert.rejects(desktop('observe')('press', { key: 'Enter' }), /Read only/)
})
test('invalid requests fail before desktop access', async () => {
  assert.throws(() => desktop('auto'))
  const run = desktop('control')
  for (const [action, args] of [
    ['click', { x: -1, y: 2 }],
    ['press', { key: 'Win' }],
    ['type_text', { text: 'a\nb' }],
    ['screenshot', { mode: 'control' }],
    ['exec', {}],
  ]) {
    await assert.rejects(run(action, args))
  }
})
test('native helper compiles and self-tests without capturing or sending events', async () => {
  const result = await checkHelper()
  assert.equal(result.platform, process.platform)
  if (process.platform === 'win32') {
    assert.equal(result.scan, 0x4e2d)
    assert.ok([28, 40].includes(result.inputSize))
    assert.equal(result.extended, 1)
  }
  assert.deepEqual(
    helperEnvironment({ DISPLAY: ':99', DESKPILOT_API_KEY: 'secret', GITHUB_TOKEN: 'secret' }),
    { DISPLAY: ':99' },
  )
})

test('pointer parameters, editing and wheel limits', async () => {
  const run = desktop()
  for (const args of [
    { x: 480, y: 0, amount: 1 },
    { x: 100, y: 100, amount: 0 },
    { x: 100, y: 100, amount: 11 },
  ])
    await assert.rejects(run('scroll', args))
  await assert.rejects(run('click', { x: 240, y: 120, count: 3 }))
  await assert.rejects(run('move', { x: 0, y: 240 }))
  assert.deepEqual((await run('move', { x: 25, y: 27 })).pointer, { x: 25, y: 27 })
  assert.equal((await run('scroll', { x: 3, y: 0, amount: -2 })).wheel, -2)
  await run('click', { x: 200, y: 100, count: 2 })
  await run('type_text', { text: 'AB' })
  await run('press', { key: 'Left' })
  await run('press', { key: 'Space' })
  const edited = await run('press', { key: 'Delete' })
  assert.equal(edited.value, 'A ')
})
