import { z } from 'zod'
import { simulated } from './src/demo.js'
import { encodeFrames, streamOptions } from './src/frames.js'
import { nativeInput, openShare } from './src/native.js'

const coord = z.number().int().min(0).max(65535)
export const tools = {
  screenshot: [
    'Get primary screen PNG and pixel dimensions. Origin is top left.',
    z.strictObject({}),
  ],
  click: [
    'Left click a pixel. Inspect a fresh screenshot first.',
    z.strictObject({ x: coord, y: coord }),
  ],
  type_text: [
    'Insert literal text in the focused field.',
    z.strictObject({
      text: z
        .string()
        .min(1)
        .max(500)
        .regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+$/u),
    }),
  ],
  press: [
    'Press one key in the foreground window.',
    z.strictObject({
      key: z.enum(['Enter', 'Tab', 'Escape', 'Backspace', 'Left', 'Right', 'Up', 'Down']),
    }),
  ],
}

export function desktop(
  mode = 'demo',
  { share = openShare, input = nativeInput, destination } = {},
) {
  if (!['demo', 'observe', 'control'].includes(mode)) throw Error('Invalid mode')
  const demo = mode === 'demo' ? simulated() : null
  let busy = false

  async function* frames(options = {}, signal, once = false) {
    const spec = streamOptions.parse(options)
    signal?.throwIfAborted()
    if (busy) throw Error('A request is already pending')
    busy = true
    let grant
    try {
      const start = performance.now()
      grant = demo
        ? { read: () => demo.capture(!once && (performance.now() - start) % 1000 < 500), signal }
        : await share(spec, signal, destination)
      grant.signal?.throwIfAborted()
      if (once) {
        const frame = await grant.read()
        grant.signal?.throwIfAborted()
        const data = (await frame.png()).toString('base64')
        grant.signal?.throwIfAborted()
        yield { mode, width: frame.width, height: frame.height, ...frame.meta, data }
      } else {
        yield* encodeFrames(grant.read, spec, grant.signal)
      }
    } finally {
      grant?.close?.()
      busy = false
    }
  }

  async function run(action, args = {}, signal) {
    if (!Object.hasOwn(tools, action)) throw Error('Unknown action')
    const validated = tools[action][1].parse(args)
    signal?.throwIfAborted()
    if (action === 'screenshot') {
      for await (const shot of frames({ frames: 1, fps: 1 }, signal, true)) return shot
      throw Error('No frame available')
    }
    if (mode === 'observe') throw Error('Read only')
    if (demo) return demo.input(action, validated)
    if (busy) throw Error('A request is already pending')
    busy = true
    try {
      return { mode, ...(await input(action, validated, signal)) }
    } finally {
      busy = false
    }
  }
  run.frames = (options, signal) => frames(options, signal)
  run.mode = mode
  return run
}
