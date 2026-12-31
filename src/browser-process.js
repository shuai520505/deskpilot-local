import { randomUUID } from 'node:crypto'
import { channel } from 'node:diagnostics_channel'
import { basename } from 'node:path'

const owners = new WeakMap()
const closing = new WeakMap()

// On Windows a Chromium process can finish but leave its pipe handles open.
// Associate just this launch with its ChildProcess while Playwright starts it.
// Never enumerate processes, search by browser name or signal a recycled PID.
export async function launchManaged(launcher, options, signal) {
  signal?.throwIfAborted()
  if (process.platform !== 'win32') return launcher.launch(options)
  const marker = '--deskpilot-instance=' + randomUUID()
  let owned
  const children = channel('child_process')
  const cancel = () => releaseChild(owned)
  const observe = ({ process: child }) => {
    child?.once('spawn', () => {
      if (
        !child.spawnargs?.includes(marker) ||
        !child.spawnargs.includes('--remote-debugging-pipe')
      )
        return
      if (
        !/^(?:chrome|chromium|msedge|headless_shell|chrome-headless-shell)\.exe$/i.test(
          basename(child.spawnfile),
        )
      )
        return
      owned = child
      if (signal?.aborted) cancel()
    })
  }
  children.subscribe(observe)
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    const browser = await launcher.launch({ ...options, args: [...(options.args ?? []), marker] })
    if (owned) owners.set(browser, owned)
    return browser
  } catch (error) {
    cancel()
    throw error
  } finally {
    signal?.removeEventListener('abort', cancel)
    children.unsubscribe(observe)
  }
}

function releaseChild(child) {
  if (!child) return
  if (child.exitCode === null && child.signalCode === null && !child.killed) {
    try {
      child.kill()
    } catch {
      return
    }
  }
  // Use only the pipes and handle created for this isolated browser.
  for (const pipe of child.stdio) pipe?.destroy()
  child.unref()
}

export function closeBrowser(browser) {
  if (!browser) return Promise.resolve()
  if (!closing.has(browser)) {
    const done = Promise.withResolvers()
    const timer = setTimeout(() => {
      releaseChild(owners.get(browser))
      done.resolve()
    }, 2500)
    timer.unref()
    Promise.resolve()
      .then(() => browser.close())
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer)
        done.resolve()
      })
    closing.set(browser, done.promise)
  }
  return closing.get(browser)
}
