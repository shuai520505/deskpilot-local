import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { z } from 'zod'
import { desktop, tools } from '../desktop.js'
import { taskEvents, taskOptions } from './agent.js'
import { liveOptions } from './live.js'
import { streamOptions } from './frames.js'

const require = createRequire(import.meta.url)
const web = (path) => new URL('../web/' + path, import.meta.url)
const assets = new Map([
  ['/', [web('index.html'), 'text/html; charset=utf-8']],
  ['/app.js', [web('app.js'), 'text/javascript; charset=utf-8']],
  ['/voice.js', [web('voice.js'), 'text/javascript; charset=utf-8']],
  ['/style.css', [web('style.css'), 'text/css; charset=utf-8']],
  ['/icon.svg', [web('icon.svg'), 'image/svg+xml']],
  [
    '/display.woff2',
    [
      require.resolve('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'),
      'font/woff2',
    ],
  ],
  [
    '/mono.woff2',
    [
      require.resolve('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'),
      'font/woff2',
    ],
  ],
])

const empty = z.strictObject({})
const schemas = new Map([
  ['/api/info', empty],
  ['/api/stop', empty],
  ['/api/reset', empty],
  ['/api/snapshot', empty],
  ['/api/click', tools.click[1]],
  ['/api/frames', streamOptions],
  ['/api/task', taskOptions],
  ['/api/live', liveOptions],
])

function reply(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(value))
}

async function body(req, schema) {
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 16384) throw Error('Request too large')
    chunks.push(chunk)
  }
  return schema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
}

export async function startConsole({
  mode = 'demo',
  provider = null,
  version = require('../package.json').version,
  port = 0,
  signal,
} = {}) {
  signal?.throwIfAborted()
  const token = randomBytes(32).toString('base64url')
  const local = () => desktop(mode, { destination: 'the local DeskPilot preview' })
  let preview = local()
  const agent = mode === 'demo' ? null : desktop(mode, { destination: provider?.origin })
  let active, origin, address

  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; img-src 'self' data: blob:",
    )
    if (req.headers.host !== address) return reply(res, 403, { error: 'Invalid host' })
    const path = req.url
    if (req.method === 'GET' && assets.has(path)) {
      const [file, mime] = assets.get(path)
      const data = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime })
      return res.end(data)
    }
    if (req.method !== 'POST' || !schemas.has(path)) return reply(res, 404, { error: 'Not found' })
    if (req.headers.origin !== origin || req.headers.authorization !== 'Bearer ' + token)
      return reply(res, 403, { error: 'Open the private link printed by DeskPilot.' })
    if (req.headers['content-type'] !== 'application/json')
      return reply(res, 415, { error: 'Expected JSON' })
    let input
    try {
      input = await body(req, schemas.get(path))
    } catch {
      return reply(res, 400, { error: 'Invalid request' })
    }
    if (res.destroyed) return
    if (path === '/api/info')
      return reply(res, 200, {
        mode,
        version,
        provider: provider ? { origin: provider.origin, name: provider.name } : null,
      })
    if (path === '/api/stop') {
      active?.abort()
      return reply(res, 200, { stopped: true })
    }
    if (active) return reply(res, 409, { error: 'Another operation is in progress' })
    if ((path === '/api/reset' || path === '/api/click') && mode !== 'demo')
      return reply(res, 403, { error: 'Demo only' })
    const job = new AbortController()
    active = job
    res.once('close', () => job.abort())
    const emit = async (event, signal = job.signal) => {
      signal.throwIfAborted()
      if (!res.write(JSON.stringify(event) + '\n')) await once(res, 'drain', { signal })
    }
    try {
      if (path === '/api/frames' || path === '/api/task' || path === '/api/live') {
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' })
        res.flushHeaders()
        if (path === '/api/frames') {
          for await (const frame of preview.frames(input, job.signal))
            await emit({ type: 'sample', frame })
        } else if (path === '/api/live') {
          await (agent ?? preview).live(provider, input, emit, job.signal)
        } else {
          for await (const event of taskEvents(agent ?? preview, provider, input, job.signal))
            await emit(event)
        }
        await emit({ type: 'end' })
        res.end()
      } else {
        if (path === '/api/reset') preview = local()
        if (path === '/api/click') await preview('click', input, job.signal)
        reply(res, 200, await preview('screenshot', {}, job.signal))
      }
    } catch (e) {
      if (res.destroyed) return
      const error = job.signal.aborted
        ? 'Stopped'
        : e instanceof z.ZodError
          ? 'Invalid arguments'
          : e.message
      if (res.headersSent) res.end(JSON.stringify({ type: 'error', error }) + '\n')
      else reply(res, 400, { error })
    } finally {
      active = undefined
    }
  }

  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    handle(req, res).catch(() => {
      if (res.headersSent) res.destroy()
      else reply(res, 500, { error: 'Local console error' })
    })
  })
  server.listen(z.number().int().min(0).max(65535).parse(port), '127.0.0.1')
  await once(server, 'listening')
  address = '127.0.0.1:' + server.address().port
  origin = 'http://' + address
  function close() {
    signal?.removeEventListener('abort', close)
    active?.abort()
    server.close()
    server.closeAllConnections()
  }
  signal?.addEventListener('abort', close, { once: true })
  if (signal?.aborted) close()
  return { url: origin + '/#' + token, origin, close }
}
