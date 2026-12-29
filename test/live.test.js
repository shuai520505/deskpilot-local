import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { desktop } from '../desktop.js'
import { simulated } from '../src/demo.js'
import { changedTarget } from '../src/live.js'

test(
  'live demo composes a stream and a task without duplicate full-frame events',
  { timeout: 12000 },
  async () => {
    const events = []
    const run = desktop()
    await run.live(null, { fps: 10, task: 'Type Hi' }, (event) => events.push(event))
    const observations = events.filter((e) => e.type === 'analysis')
    assert.deepEqual(
      observations.map((e) => e.state.value),
      ['', '', 'Hi'],
    )
    assert.ok(observations.every((e) => !e.state.data))
    assert.equal(events.filter((e) => e.type === 'done').length, 1)
    assert.equal(
      events.some((e) => e.type === 'frame'),
      false,
    )
    const frames = events.filter((e) => e.type === 'sample').map((e) => e.frame)
    assert.equal(frames[0].kind, 'full')
    assert.ok(frames.some((f) => f.kind === 'patch'))
    assert.equal((await run('screenshot')).value, 'Hi')
  },
)

function fixture() {
  const demo = simulated()
  const stop = new AbortController()
  const state = { demo, stop, opened: 0, closed: 0, frames: 0, operations: [] }
  const run = desktop('control', {
    async share(settings, parent, destination) {
      state.opened++
      state.destination = destination
      return {
        signal: AbortSignal.any([stop.signal, parent]),
        read() {
          state.frames++
          return { ...demo.capture(), meta: undefined }
        },
        close() {
          state.closed++
        },
      }
    },
    async input(action, args) {
      const start = state.frames
      await delay(150)
      assert.equal(state.frames, start, 'Screen sharing must pause for local approval')
      state.operations.push(action)
      return demo.input(action, args)
    },
  })
  return { state, run }
}

test(
  'one bounded grant, fresh task frames, pause during approval and local-only intermediate samples',
  { timeout: 12000 },
  async () => {
    const { run, state } = fixture()
    const images = []
    const provider = {
      origin: 'http://localhost',
      async plan({ shot, step }) {
        images.push(shot.data)
        await delay(260)
        return step === 1 ? { action: 'click', x: 240, y: 120 } : { action: 'done', message: 'OK' }
      },
    }
    await run.live(provider, { fps: 20, task: 'focus', limit: 3 }, () => {})
    assert.equal(state.opened, 1)
    assert.equal(state.closed, 1)
    assert.match(state.destination, /3 observations with http:\/\/localhost/)
    assert.deepEqual(state.operations, ['click'])
    assert.ok(state.frames > images.length)
    assert.equal(images.length, 2)
    assert.notEqual(images[0], images[1])
  },
)

test(
  'closing the native indicator cancels inference and prohibits later input',
  { timeout: 12000 },
  async () => {
    const { run, state } = fixture()
    const started = Promise.withResolvers()
    const provider = {
      origin: 'localhost',
      async plan(_, signal) {
        started.resolve()
        await delay(10000, null, { signal })
        return { action: 'press', key: 'Enter' }
      },
    }
    const job = run.live(provider, { fps: 10, task: 'test' }, () => {})
    await started.promise
    await assert.rejects(run('screenshot'), /pending/)
    state.stop.abort()
    await assert.rejects(job, { name: 'AbortError' })
    assert.deepEqual(state.operations, [])
    assert.equal(state.closed, 1)
  },
)

test(
  'changing a click target during inference stops the proposed input',
  { timeout: 12000 },
  async () => {
    const { run, state } = fixture()
    const provider = {
      origin: 'localhost',
      async plan() {
        state.demo.input('click', { x: 60, y: 90 })
        const before = state.frames
        while (state.frames === before) await delay(10)
        return { action: 'click', x: 62, y: 82 }
      },
    }
    await assert.rejects(
      run.live(provider, { fps: 15, task: 'check' }, () => {}),
      /target changed/,
    )
    assert.equal(state.operations.length, 0)
    assert.equal(state.closed, 1)
    const before = { width: 1, height: 1, data: Buffer.alloc(4) }
    assert.equal(changedTarget(before, { ...before, width: 2 }, {}), true)
  },
)

test('early stop cancels a live command before starting the helper', async () => {
  const { run, state } = fixture()
  const stop = new AbortController()
  stop.abort()
  await assert.rejects(
    run.live({ origin: 'local' }, { task: 'test' }, () => {}, stop.signal),
    { name: 'AbortError' },
  )
  assert.equal(state.opened, 0)
})

test('a distant animation leaves the target valid while a small change at the center interrupts it', () => {
  const image = { width: 60, height: 60, data: Buffer.alloc(60 * 60 * 4) }
  const changed = { ...image, data: Buffer.from(image.data) }
  changed.data.fill(255, 0, 60 * 4 * 10)
  const target = { x: 30, y: 30 }
  assert.equal(changedTarget(image, changed, target), false)
  for (let y = 27; y <= 33; y++) changed.data.fill(255, 4 * (y * 60 + 29), 4 * (y * 60 + 32))
  assert.equal(changedTarget(image, changed, target), true)
})
test(
  'a provider or preview client ignoring cancellation does not hold the session open',
  { timeout: 6000 },
  async () => {
    for (const stalled of ['provider', 'preview']) {
      const run = desktop()
      const stop = new AbortController()
      const hang = () => {
        stop.abort()
        return new Promise(() => {})
      }
      const provider = { origin: 'demo', plan: hang }
      const emit = (event) => {
        if (stalled === 'preview' && event.type === 'sample') return hang()
      }
      await assert.rejects(run.live(provider, { task: 'Type test' }, emit, stop.signal), {
        name: 'AbortError',
      })
      assert.equal((await run('screenshot')).value, '')
    }
  },
)
