import { z } from 'zod'
import { setTimeout as delay } from 'node:timers/promises'
import { taskEvents, taskOptions } from './agent.js'
import { encodeFrames } from './frames.js'
import { interruptible } from './cancellation.js'

export const liveOptions = taskOptions.extend({ fps: z.number().int().min(1).max(20).default(5) })

// Stop a pointer action if the proposed target changed materially while the
// provider was responding. This is a guard, not a replacement for approval.
export function changedTarget(before, after, { x, y }) {
  if (before.width !== after.width || before.height !== after.height) return true
  if (x === undefined || before === after) return false
  let changed = 0,
    pixels = 0,
    center = 0,
    centerChanged = 0
  for (let row = Math.max(0, y - 16); row < Math.min(before.height, y + 17); row++) {
    for (let col = Math.max(0, x - 16); col < Math.min(before.width, x + 17); col++) {
      const offset = 4 * (row * before.width + col)
      pixels++
      const different = before.data.readUInt32LE(offset) !== after.data.readUInt32LE(offset)
      if (different) changed++
      if (Math.abs(row - y) <= 4 && Math.abs(col - x) <= 4) {
        center++
        if (different) centerChanged++
      }
    }
  }
  return changed > pixels * 0.15 || centerChanged > center * 0.2
}

// The viewer and planner share one revocable screen grant. A decision uses
// the next fresh frame only. The intervening PNG patches stay in the viewer.
export async function liveTask({ mode, acquire, send, provider, options, emit, signal }) {
  const { task, limit, fps } = liveOptions.parse(options)
  if (!provider && mode !== 'demo')
    throw Error('Configure a vision provider before using live tasks')
  const spec = { fps, frames: fps * 60 }
  const cancel = new AbortController()
  const parent = signal ? AbortSignal.any([signal, cancel.signal]) : cancel.signal
  const destination =
    'the local preview and up to ' +
    limit +
    ' observations with ' +
    (provider?.origin ?? 'the offline demo')
  const grant = await acquire(spec, parent, false, destination)
  const stop = AbortSignal.any([parent, grant.signal ?? parent, AbortSignal.timeout(60000)])
  const publish = (event) => interruptible(stop, () => emit(event, stop))
  let requested,
    paused = false,
    requestForFrame,
    image,
    latest,
    observed,
    inflight
  async function run(action, args, requestSignal) {
    requestSignal.throwIfAborted()
    if (action !== 'screenshot') {
      paused = true
      try {
        await inflight
        requestSignal.throwIfAborted()
        if (changedTarget(observed, latest, args))
          throw Error('The target changed while planning. Review a fresh frame.')
        return await send(action, args, requestSignal)
      } finally {
        paused = false
      }
    }
    const pending = Promise.withResolvers()
    const abort = () => pending.reject(requestSignal.reason)
    requestSignal.addEventListener('abort', abort, { once: true })
    requested = pending
    try {
      return await pending.promise
    } finally {
      requested = undefined
      requestSignal.removeEventListener('abort', abort)
    }
  }
  run.mode = mode
  async function read() {
    while (paused) await delay(30, undefined, { signal: stop })
    stop.throwIfAborted()
    // A request arriving mid-capture must wait until the following frame.
    requestForFrame = requested
    inflight = (async () => {
      image = await grant.read()
      const data = await image.raw()
      latest = { width: image.width, height: image.height, data }
      return { ...image, raw: () => data }
    })()
    return inflight
  }
  async function preview() {
    for await (const frame of encodeFrames(read, spec, stop)) {
      await publish({ type: 'sample', frame })
      stop.throwIfAborted()
      if (requestForFrame && requestForFrame === requested) {
        const data = frame.kind === 'full' ? frame.data : (await image.png()).toString('base64')
        stop.throwIfAborted()
        observed = latest
        requestForFrame.resolve({
          mode,
          width: image.width,
          height: image.height,
          ...image.meta,
          data,
        })
      }
      image = undefined
    }
    throw Error('Sharing limit reached. Start a new task to continue.')
  }
  async function plan() {
    for await (const event of taskEvents(run, provider, { task, limit }, stop)) {
      if (event.type === 'frame') {
        const { data, ...state } = event.shot
        await publish({ type: 'analysis', step: event.step, state })
      } else await publish(event)
    }
  }
  const jobs = [plan(), preview()]
  try {
    await Promise.race(jobs)
  } finally {
    cancel.abort()
    grant.close?.()
    await Promise.allSettled(jobs)
  }
}
