import test from 'node:test'
import assert from 'node:assert/strict'
import png from 'pngjs'
import { desktop } from '../desktop.js'
import { FrameEncoder, changedBounds, streamOptions } from '../src/frames.js'
import { memoryFrame, simulated } from '../src/demo.js'
import { primarySource, requestHelper } from '../src/native.js'

test('keyframes, exact patches and no-op notices reconstruct the full screen', async () => {
  const encoder = new FrameEncoder()
  const demo = simulated()
  let canvas
  for (let i = 0; i <= 30; i++) {
    if (i === 1) demo.input('click', { x: 100, y: 90 })
    if (i === 2) demo.input('type_text', { text: 'A' })
    if (i === 4) demo.input('press', { key: 'Backspace' })
    const image = demo.capture()
    const f = await encoder.encode(image)
    assert.equal(f.seq, i)
    if (i === 0 || i === 30) assert.equal(f.kind, 'full')
    else assert.equal(f.base, i - 1)
    if (i === 2) assert.deepEqual(f.rect, { x: 80, y: 116, width: 6, height: 8 })
    if (i === 3) assert.equal(f.kind, 'same')
    if (f.kind === 'full') canvas = png.PNG.sync.read(Buffer.from(f.data, 'base64'))
    if (f.kind === 'patch') {
      const patch = png.PNG.sync.read(Buffer.from(f.data, 'base64'))
      png.PNG.bitblt(patch, canvas, 0, 0, patch.width, patch.height, f.rect.x, f.rect.y)
    }
    assert.ok(canvas.data.equals(image.raw()))
  }
  const resized = memoryFrame(new png.PNG({ width: 12, height: 23 }))
  assert.equal((await encoder.encode(resized)).kind, 'full')
})

test('changed bounds include disjoint edge pixels and alpha changes', () => {
  const before = Buffer.alloc(4 * 13 * 9)
  for (let i = 0; i < before.length; i++) {
    const after = Buffer.from(before)
    after[i] = 255
    const point = Math.floor(i / 4)
    assert.deepEqual(changedBounds(before, after, 13, 9), {
      x: point % 13,
      y: Math.floor(point / 13),
      width: 1,
      height: 1,
    })
  }
  const after = Buffer.from(before)
  after[0] = after[after.length - 1] = 1
  assert.deepEqual(changedBounds(before, after, 13, 9), { x: 0, y: 0, width: 13, height: 9 })
})

test('bounded observation, abort and iterator return release exclusive live access', async () => {
  for (const opts of [
    { frames: 0 },
    { fps: 21 },
    { frames: 61, fps: 1 },
    { fps: 2.2 },
    { mode: 'control' },
  ])
    assert.equal(streamOptions.safeParse(opts).success, false)
  let closed = 0
  const demo = simulated()
  const run = desktop('control', {
    share: async (_, signal) => ({ signal, read: demo.capture, close: () => closed++ }),
  })
  const stop = new AbortController()
  const stream = run.frames({ fps: 1, frames: 3 }, stop.signal)
  await stream.next()
  await assert.rejects(run('screenshot'), /pending/)
  await assert.rejects(run('press', { key: 'Tab' }), /pending/)
  const next = stream.next()
  stop.abort()
  await assert.rejects(next, { name: 'AbortError' })
  assert.equal(closed, 1)
  for await (const f of run.frames()) {
    assert.equal(f.seq, 0)
    break
  }
  await run('screenshot')
  assert.equal(closed, 3)
})

test('a stopped share discards an in-flight screenshot and unlocks', async () => {
  const stop = new AbortController()
  let closed = 0
  const run = desktop('observe', {
    share: async () => ({
      signal: stop.signal,
      read() {
        stop.abort()
        return simulated().capture()
      },
      close() {
        closed++
      },
    }),
  })
  await assert.rejects(run('screenshot'), { name: 'AbortError' })
  assert.equal(closed, 1)
})

test('helper failures and missing grants fail closed', async () => {
  const fake = (code) =>
    requestHelper({ action: 'capture' }, undefined, [process.execPath, '-e', code])
  await assert.rejects(fake('console.log(JSON.stringify({error:"Denied"}))'), /Denied/)
  await assert.rejects(fake('console.log("wrong")'), /unavailable/)
  await assert.rejects(fake('console.log(JSON.stringify({sent:true}))'), /unavailable/)
  const grant = await fake('console.log(JSON.stringify({sharing:true}));setInterval(()=>{},500)')
  assert.equal(grant.signal.aborted, false)
  grant.close()
  assert.equal(grant.signal.aborted, true)
})

test('primary selection and image adapter use physical pixels', async () => {
  assert.throws(() => primarySource({ all: () => [] }), /primary/)
  const source = primarySource({
    all: () => [
      { isPrimary: () => false },
      {
        isPrimary: () => true,
        width: () => 2,
        height: () => 1,
        captureImage: () => ({
          width: 2,
          height: 1,
          toRaw: () => Buffer.alloc(8),
          crop: (...args) => ({ toPng: () => args }),
          toPng: () => 42,
        }),
      },
    ],
  })
  const image = await source()
  assert.deepEqual(await image.png({ x: 1, y: 0, width: 1, height: 1 }), [1, 0, 1, 1])
  assert.equal(await image.png(), 42)
  assert.equal((await image.raw()).length, 8)
})
