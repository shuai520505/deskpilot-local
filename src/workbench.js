import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { connectModel, modelSettings } from './model-settings.js'
import { automate, jobOptions } from './automation.js'
import { openBrowser } from './browser.js'
import { listWindows, openWindow } from './window.js'
import { interruptible } from './cancellation.js'

// Only a URL supplied by the operator can choose the first page. No browser
// tool accepts a model-generated destination or raw script.
export function startingAddress(input) {
  if (input.startUrl) return input.startUrl
  const url = input.task.match(/https?:\/\/[^\s<>"'`，。？！；、（）【】「」“”]+/iu)?.[0]
  return url?.replace(/[.,;!?\])]+$/u, '') ?? ''
}
const empty = z.strictObject({})
export const workbenchSchemas = new Map([
  ['/api/info', empty],
  ['/api/stop', empty],
  ['/api/connect', modelSettings],
  ['/api/disconnect', empty],
  ['/api/windows', empty],
  ['/api/execute', jobOptions],
  ['/api/release', empty],
])

export function createWorkbench({
  provider,
  version,
  headless = false,
  launch = openBrowser,
  windows = listWindows,
  attach = openWindow,
}) {
  let revision = randomUUID()
  let browser,
    targets = new Map(),
    closed = false
  const info = () => ({
    mode: 'agent',
    version,
    revision,
    windows: process.platform === 'win32',
    provider: provider
      ? { origin: provider.origin, name: provider.name, format: provider.format }
      : null,
    browserOpen: Boolean(browser && !browser.signal.aborted),
  })
  async function release() {
    const previous = browser
    browser = undefined
    await previous?.close()
  }
  async function configure(path, input, signal) {
    if (path === '/api/windows') {
      const entries = await windows(signal)
      targets = new Map(entries.map((item) => [randomUUID(), item]))
      return {
        windows: [...targets].map(([id, item]) => ({ id, title: item.title, app: item.app })),
      }
    }
    if (path === '/api/release') {
      await release()
      return info()
    }
    if (path === '/api/disconnect') {
      provider = null
      revision = randomUUID()
      await release()
      return info()
    }
    if (path !== '/api/connect') throw Error('Unsupported request')
    const result = await connectModel(input, signal)
    signal.throwIfAborted()
    await release()
    signal.throwIfAborted()
    if (closed) throw Error('Closed')
    provider = result.provider
    revision = randomUUID()
    return { ...info(), ms: result.ms }
  }
  async function run(input, emit, signal) {
    if (!provider) throw Error('Connect a model first')
    if (revision !== input.revision) throw Error('Model changed. Reload the console.')
    const web = input.target === 'browser'
    if (!web && (input.startUrl || input.resume)) throw Error('Invalid target options')
    if (input.target === 'window' && !targets.has(input.windowId))
      throw Error('Choose a window again')
    if (input.target === 'desktop' && (!input.vision || input.windowId))
      throw Error('Desktop control requires vision')
    if (web && (input.windowId || (input.resume && input.startUrl)))
      throw Error('Invalid browser options')
    if (input.resume && !info().browserOpen) throw Error('Browser closed')
    const timeout = AbortSignal.timeout(300000)
    const stop = AbortSignal.any([signal, timeout])
    let driver,
      retained = false
    try {
      await emit({ type: 'starting', target: input.target }, stop)
      if (web) {
        if (!input.resume) {
          await release()
          stop.throwIfAborted()
          const opening = launch({ startUrl: startingAddress(input), signal: stop, headless })
          opening.then(
            (b) => {
              if (stop.aborted || closed) void b.close()
            },
            () => {},
          )
          browser = await interruptible(stop, () => opening)
        }
        driver = browser
      } else {
        const selected = targets.get(input.windowId)
        driver = await attach(selected, { ...input, destination: provider.origin }, stop)
      }
      stop.throwIfAborted()
      await automate({ driver, provider, options: input, signal: stop, emit })
      stop.throwIfAborted()
      if (web) {
        driver.detach()
        retained = true
      }
    } catch (e) {
      if (timeout.aborted) throw Error('Task exceeded five minutes')
      if (stop.aborted) throw Error('Stopped')
      if (driver?.signal.aborted) throw driver.signal.reason
      // Never relay Playwright traces, request payloads or arbitrary service errors.
      if (
        e.name === 'TimeoutError' ||
        /^.*(?:page|locator|browserContext|elementHandle|jsHandle|browserType)\./i.test(
          e.message,
        ) ||
        e.message.includes('\n')
      )
        throw Error('Could not access this page or element. Check the target and retry.')
      throw e
    } finally {
      if (web && !retained) await release()
      if (!web) await driver?.close()
    }
  }
  function close() {
    closed = true
    provider = null
    targets.clear()
    void release()
  }
  return { info, configure, run, close }
}
