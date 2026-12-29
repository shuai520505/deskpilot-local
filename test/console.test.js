import test from 'node:test'
import assert from 'node:assert/strict'
import { startConsole } from '../src/console.js'
import { voiceSession } from '../web/voice.js'

async function fixture(t, options = {}) {
  const app = await startConsole({ version: 'fixture', ...options })
  t.after(app.close)
  const token = new URL(app.url).hash.slice(1)
  function post(path, body = {}, headers = {}, signal) {
    return fetch(app.origin + '/api/' + path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: app.origin,
        authorization: 'Bearer ' + token,
        ...headers,
      },
      body: JSON.stringify(body),
      signal,
    })
  }
  return { ...app, post, token }
}

test('the console rejects requests without both a private link and local origin', async (t) => {
  const { post, origin, token } = await fixture(t)
  const root = await fetch(origin)
  assert.match(root.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(root.headers.get('cache-control'), 'no-store')
  assert.equal((await root.text()).includes(token), false)
  assert.equal((await fetch(origin + '/package.json')).status, 404)
  assert.equal((await fetch(origin + '/api/info')).status, 404)
  for (const headers of [
    { authorization: '' },
    { origin: 'https://example.org' },
    { origin: 'null' },
    { origin: '' },
  ])
    assert.equal((await post('info', {}, headers)).status, 403)
  assert.equal((await post('info', {}, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await post('info', { mode: 'control' })).status, 400)
  assert.equal((await post('task', { task: 'a'.repeat(17000) })).status, 400)
  assert.deepEqual(await (await post('info')).json(), {
    version: 'fixture',
    mode: 'demo',
    provider: null,
  })
})

test('live mode does not expose configuration secrets or demo controls', async (t) => {
  const provider = { name: 'test', origin: 'https://example.org', key: 'never-sent' }
  const { post } = await fixture(t, { mode: 'observe', provider })
  const info = await (await post('info')).json()
  assert.deepEqual(info.provider, { name: provider.name, origin: provider.origin })
  assert.equal((await post('click', { x: 0, y: 1 })).status, 403)
  assert.equal((await post('reset')).status, 403)
  assert.equal(
    (await post('task', { task: 'observe', endpoint: 'https://example.org' })).status,
    400,
  )
  assert.equal((await post('input')).status, 404)
})

test('console streams tasks, state, and frame patches through one demo session', async (t) => {
  const { post } = await fixture(t)
  const task = await post('task', { task: 'Type test' })
  const events = (await task.text()).trim().split('\n').map(JSON.parse)
  assert.equal(events.at(-1).type, 'end')
  assert.equal(events.at(-2).type, 'done')
  assert.equal((await (await post('snapshot')).json()).value, 'test')
  const stream = await post('frames', { frames: 6, fps: 6 })
  const updates = (await stream.text()).trim().split('\n').map(JSON.parse)
  assert.equal(updates[0].frame.kind, 'full')
  assert.ok(updates.some((e) => e.frame?.kind === 'patch'))
  assert.equal((await (await post('reset')).json()).value, '')
})

for (const method of ['stop', 'disconnect'])
  test(method + ' aborts an active inference request and unlocks the console', async (t) => {
    const started = Promise.withResolvers()
    const ended = Promise.withResolvers()
    const provider = {
      name: 'test',
      origin: 'http://localhost',
      async plan(ctx, signal) {
        started.resolve()
        return new Promise((_, reject) =>
          signal.addEventListener(
            'abort',
            () => {
              ended.resolve()
              reject(signal.reason)
            },
            { once: true },
          ),
        )
      },
    }
    const { post } = await fixture(t, { provider })
    const stop = new AbortController()
    const task = await post('task', { task: 'Test' }, {}, stop.signal)
    await started.promise
    assert.equal((await post('snapshot')).status, 409)
    if (method === 'stop') {
      await post('stop')
      const output = await task.text()
      assert.match(output, /Stopped/)
    } else stop.abort()
    await ended.promise
    assert.equal((await post('snapshot')).status, 200)
  })

test('voice is opt-in, interim results never execute and cancelled callbacks cannot act', () => {
  const called = []
  let input
  const fake = {
    SpeechRecognition: class {
      start() {
        input = this
      }
      abort() {}
    },
  }
  const emit = (text, final = true) => {
    const results = [Object.assign([{ transcript: text }], { isFinal: final })]
    input.onresult({ resultIndex: 0, results })
  }
  const voice = voiceSession(
    {
      change() {},
      transcript() {},
      error: assert.fail,
      command: (text) => called.push(text),
      stop: () => called.push('stop'),
    },
    fake,
  )
  assert.equal(input, undefined)
  voice.start('zh-CN', false)
  emit('输入 你好')
  assert.deepEqual(called, [])
  assert.equal(voice.listening, false)
  voice.start('zh-CN', true)
  emit('输入', false)
  emit('输入 世界')
  emit('停止。')
  emit('输入 以后')
  assert.deepEqual(called, ['输入 世界', 'stop'])
  assert.equal(voice.listening, false)
})
