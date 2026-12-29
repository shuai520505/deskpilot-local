import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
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
test(
  'Windows helper builds Unicode events without sending them',
  { skip: process.platform !== 'win32' },
  () => {
    const result = JSON.parse(
      execFileSync('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-File',
        'windows.ps1',
        'check',
      ]),
    )
    assert.equal(result.scan, 0x4e2d)
    assert.ok([28, 40].includes(result.inputSize))
  },
)
