import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { helperCommand, helperEnvironment } from './platform.js'
import { checkSize } from './frames.js'

// A private, per-task pipe to a visible Windows consent helper. The model
// cannot choose an HWND, request permission, or operate outside this process.
async function channel(signal) {
  if (process.platform !== 'win32') throw Error('Window automation requires Windows')
  const [file, ...args] = await helperCommand()
  signal?.throwIfAborted()
  const child = spawn(file, args, {
    windowsHide: true,
    env: helperEnvironment(),
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  const life = new AbortController()
  const reader = createInterface({ input: child.stdout, crlfDelay: Infinity })
  let pending, timer
  function close(error = Error('Window session stopped')) {
    if (life.signal.aborted) return
    signal?.removeEventListener('abort', abort)
    clearTimeout(timer)
    life.abort(error)
    pending?.reject(error)
    pending = null
    reader.close()
    child.stdin.destroy()
    if (child.exitCode === null && !child.killed) child.kill()
  }
  const abort = () => close(Error('Stopped'))
  signal?.addEventListener('abort', abort, { once: true })
  const failed = () => close(Error('Window session stopped'))
  child.on('error', failed)
  child.stdin.on('error', failed)
  child.on('close', failed)
  reader.on('line', (line) => {
    if (life.signal.aborted || !pending) return
    if (line.length > 10 * 1024 * 1024) return failed()
    let value
    try {
      value = JSON.parse(line)
    } catch {
      return failed()
    }
    if (value?.error) return close(Error(String(value.error)))
    clearTimeout(timer)
    const request = pending
    pending = null
    request.resolve(value)
  })
  function request(data, timeout = 15000) {
    life.signal.throwIfAborted()
    if (pending) throw Error('Another operation is in progress')
    const next = Promise.withResolvers()
    pending = next
    timer = setTimeout(() => close(Error('Window operation timed out')), timeout)
    child.stdin.write(Buffer.from(JSON.stringify(data)).toString('base64') + '\n')
    return next.promise
  }
  return { signal: life.signal, close, request }
}

export async function listWindows(signal) {
  const pipe = await channel(signal)
  try {
    const response = await pipe.request({ action: 'windows' })
    if (!Array.isArray(response.windows)) throw Error('Could not list windows')
    return response.windows
  } finally {
    pipe.close()
  }
}

export async function openWindow(selected, settings, signal) {
  const pipe = await channel(signal)
  try {
    const result = await pipe.request(
      {
        action: 'session',
        primary: settings.target === 'desktop',
        window: selected?.window,
        pid: selected?.pid,
        title: selected?.title,
        destination: settings.destination,
        task: settings.task,
        vision: settings.vision,
        limit: settings.limit,
      },
      90000,
    )
    if (result?.granted !== true) throw Error('Denied')
    return {
      signal: pipe.signal,
      close: pipe.close,
      async read() {
        const frame = await pipe.request({ action: 'inspect' })
        checkSize(frame)
        if (!Array.isArray(frame.elements) || !frame.data) throw Error('Invalid window capture')
        // The helper reads one extra character to distinguish an exact
        // 240-character match from the same prefix in a longer document.
        for (const el of frame.elements) {
          if (el.kind === 'Edit' && el.value?.length > 240) {
            el.value = el.value.slice(0, 240)
            el.valueCut = true
          }
        }
        return { ...frame, mode: settings.target, mime: 'image/jpeg' }
      },
      async apply(action) {
        const result = await pipe.request(action)
        if (result?.sent !== true) throw Error('Window input failed')
      },
    }
  } catch (e) {
    pipe.close()
    throw e
  }
}
