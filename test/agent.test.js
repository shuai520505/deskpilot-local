import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { desktop } from '../desktop.js'
import { taskEvents, validateDecision } from '../src/agent.js'
import { providerFromEnv } from '../src/provider.js'

async function collect(events) {
  const list = []
  for await (const event of events) list.push(event)
  return list
}

test('offline demo clicks, types, re-observes and checks text without a provider', async () => {
  const run = desktop()
  const events = await collect(taskEvents(run, null, { task: '输入 你好世界' }))
  assert.equal(events.at(-1).type, 'done')
  assert.equal(events.at(-2).shot.value, '你好世界')
  assert.deepEqual(
    events.filter((e) => e.type === 'applied').map((e) => e.action),
    ['click', 'type_text'],
  )
  assert.equal(events.find((e) => e.action === 'type_text').text, undefined)
  assert.equal(
    (await collect(taskEvents(run, null, { task: 'Backspace' }))).at(-2).shot.value,
    '你好世',
  )
  assert.equal((await collect(taskEvents(run, null, { task: 'unknown' }))).at(-1).type, 'ask')
  await assert.rejects(
    collect(taskEvents(desktop('control'), null, { task: 'click' })),
    /Configure/,
  )
})

test('a final observation cannot execute an action past the budget', async () => {
  const run = desktop()
  const events = await collect(taskEvents(run, null, { task: 'Type abc', limit: 2 }))
  assert.equal(events.at(-1).type, 'limit')
  assert.equal((await run('screenshot')).value, '')
})

test('read only, unsafe, unknown and malformed actions fail before input', () => {
  const shot = { mode: 'control', width: 480, height: 240 }
  for (const raw of [
    { action: 'exec', args: [] },
    { action: 'press', key: 'Escape', mode: 'control' },
    { action: 'click', x: 480, y: 30 },
    { action: 'click', x: 1, y: -4 },
    { action: 'wait', ms: 30000 },
    { action: 'type_text', text: '\u202eABC' },
    { action: 'type_text', text: '\ud800' },
    { action: 'done', message: '\x1b[32m' },
    [{ action: 'press', key: 'Tab' }],
    null,
  ])
    assert.throws(() => validateDecision(raw, shot))
  assert.throws(
    () => validateDecision({ action: 'press', key: 'Enter' }, { ...shot, mode: 'observe' }),
    /Read only/,
  )
})

test('cancellation between proposal and execution prevents input', async () => {
  const run = desktop()
  const stop = new AbortController()
  const events = taskEvents(run, null, { task: 'Type Hello' }, stop.signal)
  await events.next()
  await events.next()
  assert.equal((await events.next()).value.type, 'proposal')
  stop.abort()
  await assert.rejects(events.next(), { name: 'AbortError' })
  assert.equal((await run('screenshot')).active, false)
})

test('identical action with no visual change halts', async () => {
  const plan = () => ({ action: 'press', key: 'Enter' })
  await assert.rejects(collect(taskEvents(desktop(), { plan }, { task: 'Test' })), /unchanged/)
})

const env = {
  DESKPILOT_MODEL: 'fixture',
  DESKPILOT_API_KEY: 'placeholder',
  DESKPILOT_ENDPOINT: 'http://127.0.0.1:9999/v1/chat/completions',
}
test('provider destination is fixed, explicit and local or encrypted', () => {
  assert.equal(providerFromEnv({}), null)
  for (const endpoint of [
    'http://example.org',
    'https://user:secret@example.com/',
    'https://example.org/?key=a',
    'file:///tmp/a',
    'bad',
    'http://localhost.attacker.invalid/',
  ])
    assert.throws(() => providerFromEnv({ ...env, DESKPILOT_ENDPOINT: endpoint }))
  assert.throws(() => providerFromEnv({ DESKPILOT_MODEL: 'fixture' }))
  assert.throws(() => providerFromEnv({ ...env, DESKPILOT_FORMAT: 'unknown' }))
})

test('chat adapter runs a full task against a loopback vision fixture', async (t) => {
  const requests = []
  const server = createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks))
    requests.push({ body, authorization: req.headers.authorization, path: req.url })
    const { screen } = JSON.parse(body.messages[1].content[0].text)
    const decision =
      screen.value === 'Hi'
        ? { action: 'done', message: 'Verified' }
        : screen.active
          ? { action: 'type_text', text: 'Hi' }
          : { action: 'click', x: 90, y: 90 }
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(decision) } }] }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const provider = providerFromEnv({
    ...env,
    DESKPILOT_ENDPOINT: 'http://127.0.0.1:' + server.address().port + '/chat',
  })
  const events = await collect(taskEvents(desktop(), provider, { task: 'say hello' }))
  assert.equal(events.at(-1).message, 'Verified')
  assert.equal(requests.length, 3)
  const final = requests[2]
  assert.equal(final.authorization, 'Bearer placeholder')
  assert.equal(final.path, '/chat')
  assert.equal(final.body.model, 'fixture')
  assert.match(final.body.messages[1].content[1].image_url.url, /^data:image\/png;base64,iVBOR/)
  assert.equal(JSON.parse(final.body.messages[1].content[0].text).history.length, 2)
})

test('Responses and Messages request and result shapes', async () => {
  const shot = await desktop()('screenshot')
  const decision = { action: 'done', message: 'ok' }
  const text = JSON.stringify(decision)
  for (const format of ['responses', 'anthropic']) {
    const provider = providerFromEnv({ ...env, DESKPILOT_FORMAT: format }, async (_, opts) => {
      const body = JSON.parse(opts.body)
      assert.equal(opts.redirect, 'error')
      if (format === 'responses') {
        assert.equal(body.store, false)
        assert.equal(body.input[0].content[1].image_url, 'data:image/png;base64,' + shot.data)
        return Response.json({
          output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
        })
      }
      assert.equal(opts.headers['x-api-key'], 'placeholder')
      assert.equal(body.messages[0].content[0].source.data, shot.data)
      return Response.json({ content: [{ type: 'text', text }] })
    })
    assert.deepEqual(await provider.plan({ shot }), decision)
  }
})

test('provider failures are bounded and do not echo private response bodies', async () => {
  for (const response of [
    new Response('placeholder', { status: 429 }),
    new Response('placeholder'),
    Response.json({ choices: [{ message: { content: 'placeholder' } }] }),
    new Response('placeholder'.repeat(100000)),
  ]) {
    const provider = providerFromEnv(env, async () => response)
    await assert.rejects(
      provider.plan({ shot: { data: 'demo' } }),
      (err) => !err.message.includes('placeholder'),
    )
  }
  const stop = new AbortController()
  const provider = providerFromEnv(env, async (_, opts) => {
    stop.abort()
    opts.signal.throwIfAborted()
  })
  await assert.rejects(provider.plan({ shot: {} }, stop.signal), { name: 'AbortError' })
})
