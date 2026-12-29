import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'

export const streamOptions = z
  .strictObject({
    frames: z.number().int().min(1).max(1200).default(20),
    fps: z.number().int().min(1).max(20).default(5),
  })
  .refine(({ frames, fps }) => frames <= fps * 60, 'At most 60 seconds per stream')

export const watchOptions = z.strictObject({
  frames: z.number().int().min(1).max(6).default(3),
  fps: z.number().int().min(1).max(10).default(2),
})

export function checkSize({ width, height }) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > 16777216
  )
    throw Error('Unsupported screen size (maximum 16 megapixels)')
}

// Compare complete rows in native code, then inspect just the boundary columns
// of changed rows. Buffers need not start at an aligned byte offset.
export function changedBounds(before, after, width, height) {
  if (before.equals(after)) return null
  let left = width,
    right = -1,
    top = height,
    bottom = -1
  for (let y = 0; y < height; y++) {
    const start = y * width * 4,
      end = start + width * 4
    if (before.compare(after, start, end, start, end) === 0) continue
    top = Math.min(top, y)
    bottom = y
    let x = 0
    while (x < left && before.readUInt32LE(start + x * 4) === after.readUInt32LE(start + x * 4)) x++
    left = x
    x = width - 1
    while (x > right && before.readUInt32LE(start + x * 4) === after.readUInt32LE(start + x * 4))
      x--
    right = x
  }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

export class FrameEncoder {
  #last
  #seq = 0

  async encode(frame) {
    checkSize(frame)
    const { width, height } = frame
    const seq = this.#seq
    const pixels = await frame.raw()
    if (!Buffer.isBuffer(pixels) || pixels.length !== width * height * 4)
      throw Error('Invalid RGBA buffer')
    const base = { seq, time: frame.time ?? Date.now(), width, height }
    const last = this.#last
    const full = seq % 30 === 0 || last?.width !== width || last?.height !== height
    const rect = full ? null : changedBounds(last.pixels, pixels, width, height)
    let out
    if (!full && !rect) out = { ...base, kind: 'same', base: seq - 1 }
    else if (rect && rect.width * rect.height < width * height * 0.8) {
      out = {
        ...base,
        kind: 'patch',
        base: seq - 1,
        rect,
        data: (await frame.png(rect)).toString('base64'),
      }
    } else out = { ...base, kind: 'full', data: (await frame.png()).toString('base64') }
    this.#last = { width, height, pixels }
    this.#seq++
    return out
  }
}

// Consumers control backpressure. A slow consumer never queues extra captures.
export async function* encodeFrames(source, options, signal) {
  const { fps, frames } = streamOptions.parse(options)
  const encoder = new FrameEncoder()
  const interval = 1000 / fps
  const start = performance.now()
  let next = start
  for (let i = 0; i < frames; i++) {
    signal?.throwIfAborted()
    const wait = next - performance.now()
    if (wait > 0) await delay(wait, undefined, { signal })
    const now = performance.now()
    if (now - start >= 60000) break
    next = now + interval
    const frame = await source()
    signal?.throwIfAborted()
    const encoded = await encoder.encode(frame)
    signal?.throwIfAborted()
    yield encoded
  }
}
