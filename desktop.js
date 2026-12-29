import { z } from 'zod'
import { simulated } from './src/demo.js'
import { encodeFrames, streamOptions } from './src/frames.js'
import { nativeInput, openShare } from './src/native.js'

const coord = z.number().int().min(0).max(65535)
const point = { x: coord, y: coord }
export const tools = {
  screenshot: [
    'Get primary screen PNG and pixel dimensions. Origin is top left.',
    z.strictObject({}),
  ],
  click: [
    'Click a pixel once or twice. Inspect a fresh screenshot first.',
    z.strictObject({
      ...point,
      button: z.enum(['left', 'right']).default('left'),
      count: z.number().int().min(1).max(2).default(1),
    }),
  ],
  move: ['Move the pointer to a primary screen pixel.', z.strictObject(point)],
  scroll: [
    'Scroll at a pixel. Positive amounts scroll down, negative up.',
    z.strictObject({
      ...point,
      amount: z.union([z.number().int().min(-10).max(-1), z.number().int().min(1).max(10)]),
    }),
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
      key: z.enum([
        'Enter',
        'Tab',
        'Escape',
        'Backspace',
        'Left',
        'Right',
        'Up',
        'Down',
        'Space',
        'Home',
        'End',
        'PageUp',
        'PageDown',
        'Delete',
      ]),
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

  async function acquire(options, signal, blink = false, recipient = destination) {
    const spec = streamOptions.parse(options)
    signal?.throwIfAborted()
    const start = performance.now()
    if (demo)
      return { read: () => demo.capture(blink && (performance.now() - start) % 1000 < 500), signal }
    return share(spec, signal, recipient)
  }

  async function* frames(options = {}, signal, once = false) {
    const spec = streamOptions.parse(options)
    signal?.throwIfAborted()
    if (busy) throw Error('A request is already pending')
    busy = true
    let grant
    try {
      grant = await acquire(spec, signal, !once)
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
    if (busy) throw Error('A request is already pending')
    busy = true
    try {
      return await send(action, validated, signal)
    } finally {
      busy = false
    }
  }
  async function send(action, args, signal) {
    signal?.throwIfAborted()
    if (mode === 'observe') throw Error('Read only')
    if (demo) return demo.input(action, args)
    return { mode, ...(await input(action, args, signal)) }
  }
  run.live = async (provider, options, emit, signal) => {
    if (busy) throw Error('A request is already pending')
    busy = true
    try {
      const { liveTask } = await import('./src/live.js')
      await liveTask({ mode, acquire, send, provider, options, emit, signal })
    } finally {
      busy = false
    }
  }
  run.frames = (options, signal) => frames(options, signal)
  run.mode = mode
  return run
}
