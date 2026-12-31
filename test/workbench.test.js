import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import { startConsole } from '../src/console.js'
import { createWorkbench, startingAddress } from '../src/workbench.js'
import { connectModel, resolveEndpoint } from '../src/model-settings.js'
import { webAddress } from '../src/browser.js'
import { automate, jobOptions, planActions } from '../src/automation.js'

const shot = {
  mode: 'browser',
  width: 500,
  height: 300,
  text: 'Test',
  elements: [
    { id: 1, kind: 'text', name: 'Item' },
    { id: 2, kind: 'button', name: 'Add' },
  ],
  mime: 'image/jpeg',
  data: 'test-image',
}
const done = { action: 'done', message: 'Verified' }
const batch = {
  actions: [
    { action: 'fill', id: 1, text: 'tea' },
    { action: 'click', id: 2 },
  ],
}
const cfg = {
  endpoint: 'https://example.org/v1',
  model: 'text',
  key: 'fixture-only',
  format: 'chat',
}
const options = { task: 'Add tea', target: 'browser', revision: 'test', limit: 5 }
const signal = () => new AbortController().signal
const json = (value) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] })
function driver(frame = shot) {
  const sent = []
  const control = new AbortController()
  return {
    sent,
    signal: control.signal,
    read: async () => frame,
    apply: async (d) => sent.push(d),
    close() {
      control.abort()
    },
    detach() {},
  }
}
async function run(steps, extra = {}) {
  const target = driver(),
    events = [],
    calls = []
  const provider = {
    async plan(c) {
      calls.push(c)
      return steps.shift()
    },
  }
  const result = await automate({
    driver: target,
    provider,
    options,
    signal: signal(),
    emit: async (e) => events.push(e),
    ...extra,
  })
  return { result, target, events, calls }
}

test('base URLs work across protocols and are bound to one destination', async () => {
  for (const [input, format, path] of [
    ['https://example.org', 'chat', '/v1/chat/completions'],
    ['https://example.org/v1/', 'responses', '/v1/responses'],
    ['https://example.org/api/v1', 'anthropic', '/api/v1/messages'],
    ['https://example.org/custom-endpoint', 'chat', '/custom-endpoint'],
  ])
    assert.equal(resolveEndpoint(input, format).pathname, path)
  assert.throws(() => resolveEndpoint('https://example.org/v1/messages', 'chat'))
  for (const endpoint of [
    'http://example.com/v1',
    'file:///x',
    'https://key@example.org',
    'https://example.org/?token=abc',
  ])
    await assert.rejects(connectModel({ ...cfg, endpoint }, signal(), assert.fail))
  await assert.rejects(connectModel({ ...cfg, key: '' }, signal(), assert.fail))
  await assert.rejects(connectModel({ ...cfg, key: 'abc\nx' }, signal(), assert.fail))
})
test('connect makes a harmless test call, and text-only planning contains no screen image or API key', async () => {
  const posts = []
  const { provider } = await connectModel(cfg, signal(), async (url, req) => {
    posts.push(req)
    assert.equal(url, 'https://example.org/v1/chat/completions')
    assert.equal(req.headers.authorization, 'Bearer fixture-only')
    assert.equal(req.redirect, 'error')
    return json(done)
  })
  await run([], { provider, options: { ...options, goal: { kind: 'read' } } })
  assert.equal(posts.length, 2)
  for (const post of posts) assert.doesNotMatch(post.body, /test-image|fixture-only|image_url/)
  assert.match(posts[1].body, /Add tea/)
  assert.doesNotMatch(JSON.stringify(provider), /fixture-only/)
  await assert.rejects(connectModel(cfg, signal(), async () => json(batch)))
})
test('vision test uses a synthetic PNG and sends JPEG with correct metadata on real observations', async () => {
  for (const format of ['chat', 'anthropic', 'responses']) {
    const posts = []
    const { provider } = await connectModel(
      { ...cfg, format, vision: true },
      signal(),
      async (_, req) => {
        posts.push(req.body)
        const text = JSON.stringify(done)
        if (format === 'anthropic') return Response.json({ content: [{ type: 'text', text }] })
        if (format === 'responses')
          return Response.json({
            output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
          })
        return json(done)
      },
    )
    await run([], { provider, options: { ...options, vision: true } })
    assert.match(posts[0], /image\/png/)
    assert.match(posts[1], /image\/jpeg/)
    assert.match(posts[1], /test-image/)
  }
})
test('browser URL validation rejects local and privileged destinations', () => {
  assert.equal(
    startingAddress({ task: '打开 https://example.org/list，点添加。' }),
    'https://example.org/list',
  )
  assert.equal(startingAddress({ task: 'Add a task' }), '')
  assert.equal(
    startingAddress({ startUrl: 'https://fixed.example', task: 'https://example.org' }),
    'https://fixed.example',
  )
  for (const url of [
    'file:///C:/',
    'javascript:print()',
    'data:text/html,test',
    'chrome://settings',
    'http://127.1:90',
    'http://localhost',
    'http://[::1]',
    'http://169.254.169.254/',
    'https://10.2.3.4/',
    'http://foo.localhost',
    'http://192.168.0.5',
    'https://user:pass@example.org',
  ])
    assert.throws(() => webAddress(url))
  assert.equal(webAddress('https://example.org/test#top'), 'https://example.org/test#top')
})
test('batches are prevalidated, click only uses current IDs, and raw pixel actions require vision', () => {
  assert.deepEqual(planActions(batch, shot, false), batch.actions)
  for (const invalid of [
    { action: 'click', id: 3 },
    { action: 'click', x: 1, y: 1 },
    { action: 'goto', url: 'file:///x' },
    { action: 'fill', id: 1, text: 'unsafe\n' },
    { action: 'press', id: 1, key: 'Control+L' },
    { action: 'click', id: 1, x: 2, y: 4 },
    { action: 'execute', code: 'test' },
    { actions: [batch.actions[1], batch.actions[0]] },
    { actions: [batch.actions[0], { action: 'click', id: 900 }] },
    { actions: [batch.actions[0], done] },
  ])
    assert.throws(() => planActions(invalid, shot, false))
  assert.equal(planActions({ action: 'click', x: 0, y: 1 }, shot, true)[0].x, 0)
  assert.throws(() => planActions({ action: 'click', x: 0, y: 500 }, shot, true))
  const window = { ...shot, mode: 'window', elements: [{ id: 1, kind: 'Edit' }] }
  assert.equal(
    planActions(
      {
        actions: [
          { action: 'click', id: 1 },
          { action: 'type_text', text: 'A' },
        ],
      },
      window,
      false,
    ).length,
    2,
  )
  assert.throws(() => planActions({ action: 'click', id: 2 }, window, false))
})
test('two browser actions take one inference plus final verification, logs omit typed text', async () => {
  const target = driver()
  target.read = async () => ({ ...shot, items: target.sent.length === 2 ? ['tea'] : [] })
  const { events, calls, result } = await run([batch, done], { driver: target })
  assert.equal(result, 'done')
  assert.deepEqual(target.sent, batch.actions)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].history.length, 2)
  assert.ok(calls.every((c) => !('data' in c.shot)))
  assert.doesNotMatch(JSON.stringify(events), /tea/)
  assert.equal(events.filter((e) => e.type === 'frame').length, 2)
})
test('a confirmed Windows edit click tells the model to enter missing text without reclicking', async () => {
  const editor = { id: 1, kind: 'Edit', name: 'Task', focused: true, value: '' }
  const entry = { action: 'type_text', text: 'Tea' }
  const click = { action: 'click', id: 1 }
  for (const focused of [true, false]) {
    const d = driver({ ...shot, mode: 'window', elements: [{ ...editor, focused }] })
    const { calls } = await run([click, ...(focused ? [entry] : []), done], {
      driver: d,
      options: { ...options, target: 'window' },
    })
    assert.equal(calls[1].instructions.includes('A text field is focused'), focused)
    assert.ok(!calls[0].instructions.includes('A text field is focused'))
    assert.deepEqual(d.sent, focused ? [click, entry] : [click])
    assert.ok(calls.every((c) => !('data' in c.shot)))
  }
})
test('the model cannot click the same populated Windows field again after typing', async () => {
  const click = { action: 'click', id: 1 }
  const entry = { action: 'type_text', text: 'Tea' }
  for (const next of [1, 2]) {
    const d = driver()
    d.read = async () => ({
      ...shot,
      mode: 'window',
      elements: [
        {
          id: 1,
          kind: 'Edit',
          name: 'Task',
          focused: true,
          value: d.sent.length >= 2 ? 'Tea' : '',
        },
        { id: 2, kind: 'Button', name: 'Add' },
      ],
    })
    const after = { action: 'click', id: next }
    const { calls, events, result } = await run([click, entry, after, done], {
      driver: d,
      options: { ...options, task: 'Type Tea', target: 'window' },
    })
    assert.deepEqual(d.sent, next === 1 ? [click, entry] : [click, entry, after])
    assert.equal(
      events.some((e) => e.type === 'verifying'),
      next === 1,
    )
    assert.equal(calls.length, next === 1 ? 3 : 4)
    if (next === 1) assert.equal(result, 'done')
  }
})
test('a blank submit is corrected before input, then a second submit only triggers local verification', async () => {
  const submit = { action: 'click', id: 2 }
  const d = driver()
  d.read = async () => ({
    ...shot,
    text: d.sent.length ? 'Added tea' : 'Enter a task',
    items: d.sent.length ? ['tea'] : [],
    elements: [shot.elements[0], { ...shot.elements[1], submit: true, formInvalid: true }],
  })
  const { calls, events } = await run([submit, batch, submit, done], { driver: d })
  assert.deepEqual(d.sent, batch.actions)
  assert.equal(events.filter((e) => e.type === 'recovery' && e.reason === 'incomplete').length, 1)
  assert.match(calls[1].instructions, /form is incomplete/)
  assert.equal(calls.length, 3)
  assert.equal(events.at(-1).proof, 'item')
  assert.equal(events.filter((e) => e.type === 'applied').length, 2)
  const empty = driver(await d.read())
  await assert.rejects(run([submit, submit], { driver: empty }), /required fields/)
  assert.deepEqual(empty.sent, [])
})
test('repeated form submission is blocked without asking the same model to verify itself', async () => {
  const d = driver({ ...shot, text: 'tea' })
  const { calls, events, result } = await run([batch, batch, done], { driver: d })
  assert.equal(calls.length, 2)
  assert.equal(result, 'unverified')
  assert.equal(d.sent.length, 2)
  assert.ok(events.some((e) => e.type === 'verifying'))
  assert.equal(events.at(-1).reason, 'no-proof')
})
test('stop after a proposal cancels a batch before any input', async () => {
  const stop = new AbortController()
  const d = driver()
  await assert.rejects(
    run([batch], {
      signal: stop.signal,
      driver: d,
      emit: async (e) => {
        if (e.type === 'proposal') stop.abort()
      },
    }),
  )
  assert.deepEqual(d.sent, [])
})
test('bad decisions only get one correction and count towards the budget', async () => {
  const { target, calls, result } = await run([{ bogus: true }, batch, batch], {
    options: { ...options, limit: 3 },
  })
  assert.equal(result, 'limit')
  assert.equal(target.sent.length, 2)
  assert.equal(calls.length, 3)
  await assert.rejects(run([{ bogus: true }, batch], { options: { ...options, limit: 2 } }))
  await assert.rejects(run([{}, {}]))
})
test('an opaque choice binds a task to the exact selected window only', async () => {
  const entry = { title: 'fixture', app: 'editor', window: 4242, pid: 100 }
  const d = driver({ ...shot, mode: 'window' })
  const wb = createWorkbench({
    provider: { name: 'fixture', origin: 'https://example.org', plan: () => done },
    windows: async () => [entry],
    attach: async (w, cfg) => {
      assert.equal(w, entry)
      assert.equal(cfg.destination, 'https://example.org')
      return d
    },
  })
  const { windows } = await wb.configure('/api/windows', {}, signal())
  assert.equal(windows[0].pid, undefined)
  assert.equal(windows[0].window, undefined)
  const opts = jobOptions.parse({
    ...options,
    revision: wb.info().revision,
    target: 'window',
    windowId: windows[0].id,
  })
  await assert.rejects(wb.run({ ...opts, windowId: '4242' }, assert.fail, signal()))
  await wb.run(opts, async () => {}, signal())
  assert.equal(d.signal.aborted, true)
  wb.close()
})

test('primary display requires explicit vision and has a separate driver scope', async () => {
  const d = driver({ ...shot, mode: 'desktop', elements: [] })
  let grants = 0
  const wb = createWorkbench({
    provider: {
      origin: cfg.endpoint,
      name: 'model',
      plan: (c) => (c.history.length ? done : { action: 'click', x: 220, y: 125 }),
    },
    attach: async (selected, cfg) => {
      grants++
      assert.equal(selected, undefined)
      assert.equal(cfg.target, 'desktop')
      assert.equal(cfg.vision, true)
      return d
    },
  })
  const opts = jobOptions.parse({ ...options, revision: wb.info().revision, target: 'desktop' })
  await assert.rejects(wb.run(opts, assert.fail, signal()), /requires vision/)
  await assert.rejects(wb.run({ ...opts, vision: true, windowId: 'wrong' }, assert.fail, signal()))
  assert.equal(grants, 0)
  await wb.run({ ...opts, vision: true }, async () => {}, signal())
  assert.equal(grants, 1)
  assert.equal(d.sent.length, 1)
  assert.equal(d.sent[0].x, 220)
  assert.equal(d.signal.aborted, true)
  wb.close()
})

test('authenticated workbench pins a tested provider, never exposes keys, rejects stale tasks and keeps legacy routes separate', async (t) => {
  const requests = []
  const service = createServer(async (req, res) => {
    const chunks = []
    for await (const part of req) chunks.push(part)
    requests.push({
      key: req.headers.authorization,
      path: req.url,
      body: Buffer.concat(chunks).toString(),
    })
    if (req.headers.authorization !== 'Bearer fixture-only') {
      res.writeHead(401)
      return res.end('hidden-secret')
    }
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(done) } }] }))
  })
  service.listen(0, '127.0.0.1')
  await once(service, 'listening')
  t.after(() => service.close())
  const app = await startConsole({ mode: 'agent' })
  t.after(app.close)
  const headers = {
    authorization: 'Bearer ' + new URL(app.url).hash.slice(1),
    origin: app.origin,
    'content-type': 'application/json',
  }
  const post = (path, body = {}, extra = {}) =>
    fetch(app.origin + '/api/' + path, {
      method: 'POST',
      headers: { ...headers, ...extra },
      body: JSON.stringify(body),
    })
  const settings = { ...cfg, endpoint: 'http://127.0.0.1:' + service.address().port + '/v1' }
  const root = await (await fetch(app.origin)).text()
  assert.match(root, /id="api-key"/)
  assert.match(root, /workbench\.js/)
  assert.equal((await post('connect', settings, { origin: 'https://example.org' })).status, 403)
  assert.equal((await post('connect', settings, { authorization: '' })).status, 403)
  assert.equal((await post('task', { task: 'demo' })).status, 404)
  assert.equal(requests.length, 0)
  const old = await (await post('info')).json()
  const current = await (await post('connect', settings)).json()
  assert.notEqual(current.revision, old.revision)
  assert.equal(current.provider.name, 'text')
  assert.doesNotMatch(JSON.stringify(current), /fixture-only/)
  assert.doesNotMatch(await (await post('info')).text(), /fixture-only/)
  assert.equal(requests[0].key, 'Bearer fixture-only')
  assert.equal(requests[0].path, '/v1/chat/completions')
  const invalid = await post('connect', { ...settings, key: 'wrong-key' })
  assert.equal(invalid.status, 400)
  assert.doesNotMatch(await invalid.text(), /wrong-key|hidden-secret/)
  assert.equal((await (await post('info')).json()).revision, current.revision)
  assert.match(
    await (await post('execute', { ...options, revision: old.revision })).text(),
    /Model changed/,
  )
  assert.equal((await post('execute', { ...options, endpoint: 'https://example.org' })).status, 400)
  assert.equal((await (await post('disconnect')).json()).provider, null)
  assert.equal(requests.length, 2)
})
