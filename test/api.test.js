import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameDecoder, desktop } from 'deskpilot-local'
import { FrameEncoder } from '../src/frames.js'
import { simulated } from '../src/demo.js'
import { PNG } from 'pngjs'

test('SDK decoder rejects missing and corrupt patches and resynchronizes', async () => {
  const s = simulated()
  const encoder = new FrameEncoder()
  const decoder = new FrameDecoder()
  const full = await encoder.encode(s.capture())
  s.input('click', { x: 100, y: 100 })
  const patch = await encoder.encode(s.capture())
  const same = await encoder.encode(s.capture())
  assert.throws(() => decoder.png(), /No frame/)
  assert.throws(() => decoder.push(patch), /Missing base/)
  decoder.push(full)
  assert.throws(() => decoder.push(same), /Missing base/)
  assert.throws(() => decoder.push({ ...patch, rect: { ...patch.rect, x: -1 } }), /rectangle/)
  assert.throws(() => decoder.push({ ...patch, data: 'AA' }), /format/)
  assert.equal(decoder.seq, 0)
  decoder.push(patch)
  decoder.push(same)
  assert.equal(decoder.seq, 2)
  assert.ok(PNG.sync.read(decoder.png()).data.equals(s.capture().raw()))
  decoder.push({ ...full, seq: 60 })
  assert.equal(decoder.seq, 60)
})

test('package imports create independent sessions', async () => {
  const a = desktop('demo'),
    b = desktop()
  await a('press', { key: 'Tab' })
  await a('type_text', { text: 'sample' })
  assert.equal((await b('screenshot')).value, '')
})
