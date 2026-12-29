import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'
import { checkSize } from './frames.js'

const require = createRequire(import.meta.url)
const file = (path) => fileURLToPath(new URL(path, import.meta.url))

export function helperCommand() {
  if (process.platform === 'win32')
    return [
      process.env.SystemRoot + '/System32/WindowsPowerShell/v1.0/powershell.exe',
      '-NoProfile',
      '-NonInteractive',
      '-File',
      file('../windows.ps1'),
    ]
  throw Error('Live mode requires Windows')
}

// No shell, secrets or input data on the helper command line. A grant is valid
// only while the visible consent helper remains alive.
export function requestHelper(request, signal, command = helperCommand()) {
  signal?.throwIfAborted()
  return new Promise((resolve, reject) => {
    const [executable, ...args] = command
    const child = spawn(executable, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    const lifetime = new AbortController()
    let ready = false,
      buffer = ''
    const timeout = setTimeout(() => close(Error('Approval timed out')), 60000)
    const onAbort = () => close(signal.reason)
    function close(reason = Error('Sharing stopped')) {
      if (lifetime.signal.aborted) return
      clearTimeout(timeout)
      signal?.removeEventListener('abort', onAbort)
      lifetime.abort(reason)
      if (child.exitCode === null && !child.killed) child.kill()
      if (!ready) reject(reason)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    const failed = () =>
      close(
        Error('Desktop helper unavailable. Check system permissions and installed dependencies.'),
      )
    child.on('error', failed)
    child.stdin.on('error', failed)
    child.on('exit', () => {
      if (ready) close()
    })
    child.on('close', () => (ready ? close() : failed()))
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      if (lifetime.signal.aborted || ready) return
      buffer += chunk
      if (buffer.length > 8192) return failed()
      if (!buffer.includes('\n')) return
      let response
      try {
        response = JSON.parse(buffer.split('\n')[0])
      } catch {
        return failed()
      }
      if (response?.error) return close(Error(String(response.error)))
      if (request.action === 'capture' ? response?.sharing !== true : response?.sent !== true)
        return failed()
      ready = true
      clearTimeout(timeout)
      resolve({ response, signal: lifetime.signal, close })
      if (request.action !== 'capture') close()
      else if (child.exitCode !== null) close()
    })
    child.stdin.end(Buffer.from(JSON.stringify(request)).toString('base64') + '\n')
  })
}

export function loadCapture() {
  try {
    return require('node-screenshots').Monitor
  } catch {
    throw Error('Screen capture unavailable. Install optional dependencies and desktop libraries.')
  }
}

export function primarySource(Monitor = loadCapture()) {
  const monitors = Monitor.all()
  const monitor =
    monitors.find((m) => m.isPrimary()) ?? (monitors.length === 1 ? monitors[0] : null)
  if (!monitor) throw Error('No primary monitor found')
  checkSize({ width: monitor.width(), height: monitor.height() })
  return async () => {
    const image = await monitor.captureImage()
    checkSize(image)
    return {
      width: image.width,
      height: image.height,
      time: Date.now(),
      raw: () => image.toRaw(),
      async png(rect) {
        if (!rect) return image.toPng()
        const patch = await image.crop(rect.x, rect.y, rect.width, rect.height)
        return patch.toPng()
      },
    }
  }
}

export async function openShare({ frames, fps }, signal, destination = 'calling client') {
  const seconds = Math.min(60, Math.ceil(frames / fps) + 2)
  const grant = await requestHelper({ action: 'capture', frames, seconds, destination }, signal)
  const expires = AbortSignal.timeout(seconds * 1000)
  const combined = AbortSignal.any([grant.signal, expires])
  try {
    await delay(250, undefined, { signal: combined })
    const read = primarySource()
    combined.throwIfAborted()
    return { read, signal: combined, close: grant.close }
  } catch (e) {
    grant.close()
    throw e
  }
}

export async function nativeInput(action, args, signal) {
  const { response } = await requestHelper({ action, ...args }, signal)
  return response
}
