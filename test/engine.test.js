import test from 'node:test'
import assert from 'node:assert/strict'
import { automate, jobOptions, planActions } from '../src/automation.js'
import { BeforeInputError, ModelBusyError } from '../src/recovery.js'
import { providerFromEnv } from '../src/provider.js'
import { closeBrowser, launchManaged } from '../src/browser-process.js'

const done = { action: 'done', message: 'I added Buy tea.' }
const add = { action: 'click', id: 2 }
const fill = { action: 'fill', id: 1, text: 'Buy tea' }
const pair = { actions: [fill, add] }
const base = {
  task: 'Add Buy tea to this empty list.',
  target: 'browser',
  revision: 'local-test',
  limit: 6,
}
const frame = (overrides = {}) => ({
  mode: 'browser',
  url: 'practice',
  width: 900,
  height: 600,
  elements: [
    { id: 1, kind: 'text', name: 'Task' },
    { id: 2, kind: 'button', name: 'Add', submit: true },
  ],
  text: '0 items',
  items: [],
  data: 'JPEG',
  mime: 'image/jpeg',
  ...overrides,
})
const added = () => frame({ text: 'Buy tea 1 item', items: ['Buy tea'] })
async function run(
  plans,
  { frames = [frame()], options = {}, apply, signal, emit, ...extra } = {},
) {
  const events = [],
    calls = [],
    sent = []
  let reads = 0
  const driver = {
    signal: new AbortController().signal,
    read: async () => structuredClone(frames[Math.min(reads++, frames.length - 1)]),
    apply: async (d, s) => {
      await apply?.(d, s)
      sent.push(d)
    },
    settle: async () => {},
    ...extra,
  }
  const result = await automate({
    driver,
    options: { ...base, ...options },
    signal: signal ?? new AbortController().signal,
    emit: async (e) => {
      events.push(e)
      await emit?.(e)
    },
    provider: {
      plan: async (ctx) => {
        calls.push(ctx)
        const d = plans[Math.min(calls.length - 1, plans.length - 1)]
        if (d instanceof Error) throw d
        return d
      },
    },
  })
  return { events, calls, sent, result, reads, last: events.at(-1) }
}

test('a model cannot declare an empty list complete, even twice', async () => {
  const run1 = await run([done])
  assert.equal(run1.result, 'unverified')
  assert.equal(run1.sent.length, 0)
  assert.equal(run1.calls.length, 2)
  assert.equal(run1.last.reason, 'no-action')
  assert.equal(
    run1.events.some((e) => e.type === 'done'),
    false,
  )
})
test('one correction can recover an early false completion and verify a fresh observation', async () => {
  const r = await run([done, pair, done], { frames: [frame(), frame(), added()] })
  assert.equal(r.result, 'done')
  assert.equal(r.last.proof, 'item')
  assert.equal(r.last.calls, 3)
  assert.equal(r.last.recoveries, 1)
  assert.deepEqual(r.sent, [fill, add])
})
test('unchanged, unrelated or pre-existing content and a changed image cannot prove creation', async () => {
  for (const [before, after] of [
    [frame(), frame()],
    [frame(), frame({ data: 'other', text: 'Buy tea', items: ['Buy teapot'] })],
    [added(), added()],
    [frame(), frame({ items: ['Buy tea', 'Buy tea'] })],
  ]) {
    const r = await run([pair, done], { frames: [before, after] })
    assert.equal(r.result, 'unverified')
    assert.deepEqual(r.sent, [fill, add])
  }
})
test('local criteria stop immediately without a model call and stay outside the model context', async () => {
  const goal = { kind: 'text', value: 'Entry accepted' }
  const prior = await run([pair], {
    frames: [frame({ text: 'Entry accepted' })],
    options: { goal },
  })
  assert.equal(prior.result, 'done')
  assert.equal(prior.last.already, true)
  assert.equal(prior.calls.length, 0)
  const r = await run([pair], {
    frames: [frame(), frame({ text: 'Entry accepted' })],
    options: { goal, limit: 2 },
  })
  assert.equal(r.result, 'done')
  assert.equal(r.last.proof, 'text')
  assert.equal(r.calls.length, 1)
  assert.equal(r.last.calls, 1)
  assert.equal(r.last.actions, 2)
  assert.doesNotMatch(JSON.stringify(r.calls), /Entry accepted/)
})
test('strict field checks require an exact untruncated value in an unambiguous editor', async () => {
  const goal = { kind: 'field', name: 'Task', value: 'Tea' }
  const edit = { id: 1, kind: 'Edit', name: 'Task', value: 'Tea' }
  const options = { target: 'window', task: 'Enter Tea', goal }
  const shot = (els) => frame({ mode: 'window', elements: els })
  for (const els of [
    [edit, { ...edit, id: 2 }],
    [{ ...edit, name: 'Other' }],
    [{ ...edit, valueCut: true }],
    [{ ...edit, value: 'Teapot' }],
  ]) {
    const r = await run([done], { frames: [shot(els)], options })
    assert.equal(r.result, 'unverified')
  }
  const r = await run([{ action: 'type_text', text: 'Tea' }], {
    frames: [shot([{ ...edit, value: '' }]), shot([edit])],
    options,
  })
  assert.equal(r.result, 'done')
  assert.equal(r.last.proof, 'field')
  assert.equal(r.calls.length, 1)
})
test('checking a box requires reading back its actual state and name', async () => {
  const box = { id: 1, kind: 'checkbox', name: 'Book room', checked: false }
  const frames = [frame({ elements: [box] }), frame({ elements: [{ ...box, checked: true }] })]
  const options = { task: 'Check Book room', goal: { kind: 'checked', value: 'Book room' } }
  const r = await run([{ action: 'check', id: 1, checked: true }], { frames, options })
  assert.equal(r.last.proof, 'checked')
  assert.equal(r.calls.length, 1)
  const failed = await run([done], { frames: [frames[0]], options })
  assert.equal(failed.result, 'unverified')
  assert.equal(
    (
      await run([done], {
        frames: [frames[0]],
        options: { ...options, goal: { kind: 'unchecked', value: 'Book room' } },
      })
    ).last.proof,
    'unchecked',
  )
})
test('a read-only request never sends input, an answer never certifies an edit', async () => {
  const options = { goal: { kind: 'read' }, task: 'Tell me the title' }
  const read = await run([done], { options })
  assert.equal(read.result, 'answer')
  const denied = await run([pair], { options })
  assert.equal(denied.result, 'unverified')
  assert.equal(denied.sent.length, 0)
  assert.equal(denied.calls.length, 1)
})
test('desktop images alone cannot certify an edit or accept text criteria', async () => {
  const options = { target: 'desktop', vision: true }
  assert.throws(() =>
    jobOptions.parse({ ...base, ...options, goal: { kind: 'text', value: 'Tea' } }),
  )
  const r = await run([{ action: 'click', x: 30, y: 45 }, done], {
    options,
    frames: [
      frame({ mode: 'desktop', elements: [] }),
      frame({ mode: 'desktop', elements: [], data: 'updated' }),
    ],
  })
  assert.equal(r.result, 'unverified')
  assert.equal(r.last.reason, 'visual')
})
test('the operator owns the finish condition and the model cannot change it', () => {
  assert.throws(() => jobOptions.parse({ ...base, goal: { kind: 'text', value: '   ' } }))
  assert.throws(() =>
    jobOptions.parse({ ...base, goal: { kind: 'field', value: 'Hello', script: 'a' } }),
  )
  assert.throws(() =>
    planActions({ ...done, goal: { kind: 'text', value: '0 items' } }, frame(), false),
  )
})

test('a stale target mid-batch keeps the successful prefix and replans using current IDs', async () => {
  const moved = frame({
    elements: [
      { id: 1, kind: 'text', name: 'Task', value: 'Buy tea' },
      { id: 3, kind: 'button', name: 'Add', submit: true },
    ],
  })
  const update = { action: 'click', id: 3 }
  const r = await run([pair, update, done], {
    frames: [frame(), moved, added()],
    apply: async (d) => {
      if (d.id === 2) throw new BeforeInputError()
    },
  })
  assert.deepEqual(r.sent, [fill, update])
  assert.equal(r.calls[1].history.length, 1)
  assert.match(r.calls[1].instructions, /BEFORE input/)
  assert.equal(r.last.proof, 'item')
  assert.equal(r.events.find((e) => e.type === 'recovery').completed, 1)
})
test('a timeout with uncertain input or a loss of native focus never triggers a retry', async () => {
  let count = 0
  for (const [target, error] of [
    ['browser', Error('Timeout after input')],
    ['window', Error('Window changed or lost focus')],
    ['window', new BeforeInputError()],
  ]) {
    await assert.rejects(
      run([add], {
        frames: [frame({ mode: target })],
        options: { target },
        apply: async () => {
          count++
          throw error
        },
      }),
      { message: error.message },
    )
  }
  assert.equal(count, 3)
})
test('a second stale target stops instead of repeatedly clicking', async () => {
  let attempts = 0
  await assert.rejects(
    run([add], {
      apply: async () => {
        attempts++
        throw new BeforeInputError()
      },
    }),
    /Browser target changed/,
  )
  assert.equal(attempts, 2)
})
test('temporary API failure uses the normal budget, respects cancellation and only retries once', async () => {
  const busy = new ModelBusyError(503, 10)
  const r = await run([busy, pair, done], { frames: [frame(), frame(), added()] })
  assert.equal(r.last.calls, 3)
  assert.equal(r.last.recoveries, 1)
  assert.equal(r.last.proof, 'item')
  assert.equal(r.reads, 3)
  await assert.rejects(run([busy, busy]), /503/)
  const stop = new AbortController()
  let sent = 0
  await assert.rejects(
    run([busy, pair], {
      signal: stop.signal,
      emit: async (e) => {
        if (e.type === 'recovery') stop.abort()
      },
      apply: async () => {
        sent++
      },
    }),
    { name: 'AbortError' },
  )
  assert.equal(sent, 0)
})
test('only short service retry windows qualify, authentication and long backoff stop at once', async () => {
  for (const [status, after, canRetry] of [
    [503, '1', true],
    [429, '30', false],
    [429, '5.5', false],
    [502, 'unavailable', false],
    [401, '1', false],
    [400, '0', false],
  ]) {
    const provider = providerFromEnv(
      { DESKPILOT_ENDPOINT: 'http://127.0.0.1:1234/v1/chat/completions', DESKPILOT_MODEL: 'test' },
      async () => new Response('not logged', { status, headers: { 'retry-after': after } }),
    )
    await assert.rejects(
      provider.plan({ shot: frame() }),
      (e) => e.message.endsWith(String(status)) && e instanceof ModelBusyError === canRetry,
    )
  }
})
test('the same preview is not retransmitted while a vision model gets complete frames', async () => {
  const r = await run([fill, done], { options: { vision: true } })
  const rendered = r.events.filter((e) => e.type === 'frame')
  assert.equal(rendered[0].shot.data, 'JPEG')
  assert.ok(rendered[1].unchanged)
  assert.equal(rendered[1].shot.data, undefined)
  assert.ok(r.calls.every((c) => c.shot.data === 'JPEG'))
})
test('six mixed actions can use one model call, unsafe batches fail before any input', async () => {
  const fields = frame({
    elements: [
      { id: 1, kind: 'text', name: 'Name', form: 1 },
      { id: 2, kind: 'select', name: 'Size', form: 1, options: ['S', 'M'] },
      { id: 3, kind: 'checkbox', checked: false, form: 1 },
      { id: 4, kind: 'textarea', name: 'Info', form: 1 },
      { id: 5, kind: 'text', name: 'City', form: 1 },
      { id: 6, kind: 'button', name: 'Save', submit: true, form: 1 },
      { id: 7, kind: 'button', name: 'Other', form: 2 },
    ],
  })
  const actions = [
    { action: 'fill', id: 1, text: 'Dev' },
    { action: 'select', id: 2, label: 'S' },
    { action: 'check', id: 3, checked: true },
    { action: 'fill', id: 4, text: 'Info' },
    { action: 'fill', id: 5, text: 'New York' },
    { action: 'click', id: 6 },
  ]
  const r = await run([{ actions }], {
    frames: [fields, frame({ text: 'Saved' })],
    options: { goal: { kind: 'text', value: 'Saved' } },
  })
  assert.deepEqual(r.sent, actions)
  assert.equal(r.last.batches, 1)
  assert.equal(r.last.calls, 1)
  assert.equal(r.last.actions, 6)
  for (const invalid of [
    [...actions, { action: 'click', id: 7 }],
    [actions[0], actions[0]],
    [actions[0], { action: 'click', id: 7 }],
    [actions[0], { action: 'select', id: 2, label: 'Wrong' }],
    [actions[0], { action: 'check', id: 2, checked: true }],
    [actions[0], { action: 'fill', id: 6, text: 'Invalid' }],
    [actions[0], { action: 'click', id: 1 }],
    [actions[5], actions[2]],
  ])
    assert.throws(() => planActions({ actions: invalid }, fields, false))
})
test('a final turn is never allowed to dispatch input', async () => {
  const r = await run([fill, add], { options: { limit: 2 } })
  assert.equal(r.result, 'limit')
  assert.deepEqual(r.sent, [fill])
  assert.equal(r.last.calls, 2)
})

test('auto never accepts a partial task literal, a compound edit or an unrelated checkbox', async () => {
  for (const task of [
    base.task,
    'Add tea and call Sam',
    'Add “tea” and mark it done',
    '添加买茶',
  ]) {
    const text = task.startsWith('添加') ? '茶' : 'tea'
    const r = await run([{ actions: [{ ...fill, text }, add] }, done], {
      frames: [frame(), frame({ items: [text] })],
      options: { task },
    })
    assert.equal(r.result, 'unverified')
  }
  const box = { id: 1, kind: 'checkbox', name: 'Next week', checked: false }
  const r = await run([{ action: 'click', id: 1 }, done], {
    frames: [frame({ elements: [box] }), frame({ elements: [{ ...box, checked: true }] })],
    options: { task: 'Check Today' },
  })
  assert.equal(r.result, 'unverified')
})
test('a browser claim checks the latest state if a result appeared or vanished during inference', async () => {
  for (const [earlier, latest, result] of [
    [added(), frame(), 'unverified'],
    [frame(), added(), 'done'],
  ]) {
    const r = await run([pair, done], { frames: [frame(), earlier], recheck: async () => latest })
    assert.equal(r.result, result)
    assert.equal(r.calls.length, 2)
    assert.equal(r.events.filter((e) => e.type === 'frame').length, 3)
    assert.deepEqual(r.sent, [fill, add])
  }
})
test('a narrowly requested native field change can be verified with an exact readback', async () => {
  const edit = { id: 1, kind: 'Edit', name: 'Task' }
  const snap = (value) => frame({ mode: 'window', elements: [{ ...edit, value }] })
  const r = await run(
    [
      {
        actions: [
          { action: 'click', id: 1 },
          { action: 'type_text', text: 'Tea' },
        ],
      },
      done,
    ],
    {
      options: {
        target: 'window',
        task: 'Click the Task field once and type exactly Tea. When the field contains Tea, finish.',
      },
      frames: [snap(''), snap('Tea')],
    },
  )
  assert.equal(r.last.proof, 'field')
})

test('a negated edit never causes an early-claim correction or automatic proof', async () => {
  for (const task of ['Do not add Buy tea', '请勿添加“Buy tea”']) {
    const r = await run([done], { options: { task } })
    assert.equal(r.result, 'unverified')
    assert.equal(r.calls.length, 1)
    assert.equal(r.sent.length, 0)
    const mistaken = await run([pair, done], { options: { task }, frames: [frame(), added()] })
    assert.equal(mistaken.result, 'unverified')
  }
})

test('browser lifecycle handles pre-cancellation and repeated close without a second launch', async () => {
  let launched = 0
  let closed = 0
  const launcher = {
    async launch() {
      launched++
      return {
        async close() {
          closed++
        },
      }
    },
  }
  await assert.rejects(launchManaged(launcher, {}, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(launched, 0)
  const browser = await launchManaged(launcher, {})
  await Promise.all([closeBrowser(browser), closeBrowser(browser)])
  await closeBrowser(browser)
  assert.equal(launched, 1)
  assert.equal(closed, 1)
})

test('only loopback agent turns receive a longer CPU timeout and remain cancellable', async (t) => {
  const timeout = t.mock.method(AbortSignal, 'timeout', () => new AbortController().signal)
  const local = 'http://127.0.0.1:8080/v1/chat/completions'
  const context = {
    instructions: 'Return JSON',
    shot: frame(),
    task: 'List one item',
    history: [],
    step: 1,
    limit: 2,
  }
  const send = async () =>
    Response.json({ choices: [{ message: { content: JSON.stringify(done) } }] })
  for (const [url, ctx, ms] of [
    [local, context, 120000],
    ['http://[::1]:1234/v1', context, 120000],
    ['https://localhost.example.com/v1', context, 45000],
    [local, { ...context, shot: { mode: 'connection-test' } }, 45000],
    [local, { shot: frame() }, 45000],
  ]) {
    const endpoint = providerFromEnv({ DESKPILOT_ENDPOINT: url, DESKPILOT_MODEL: 'test' }, send)
    const result = await endpoint.plan(ctx)
    assert.equal(timeout.mock.calls.at(-1).arguments[0], ms)
    assert.deepEqual(result, done)
  }
  const controller = new AbortController()
  const endpoint = providerFromEnv(
    { DESKPILOT_ENDPOINT: local, DESKPILOT_MODEL: 'test' },
    async (_, { signal }) => {
      controller.abort()
      signal.throwIfAborted()
    },
  )
  await assert.rejects(endpoint.plan(context, controller.signal), { name: 'AbortError' })
})
