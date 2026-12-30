import { readFile } from 'node:fs/promises'
import { isIP } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { changedTarget } from './live.js'
import { helperEnvironment } from './platform.js'

const practice = 'https://deskpilot.invalid/practice'
const viewport = { width: 1280, height: 800 }

// Never point the model at the user's browser profile, extension pages,
// local files or the console. This URL check is not a network sandbox.
export function webAddress(input) {
  const bad = () => {
    throw Error('Use a public HTTP or HTTPS page without credentials')
  }
  let url
  try {
    url = new URL(input)
  } catch {
    bad()
  }
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    input.length > 2048
  )
    bad()
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    !host.includes('.') ||
    host.startsWith('[') ||
    host.endsWith('.invalid')
  )
    bad()
  if (isIP(host) === 4) {
    const [a, b] = host.split('.').map(Number)
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    )
      bad()
  }
  return url.href
}

export async function launchBrowser({ headless = false } = {}) {
  const channels = headless ? [undefined, 'chrome', 'msedge'] : ['chrome', undefined, 'msedge']
  for (const channel of channels) {
    try {
      return await chromium.launch({
        headless,
        channel,
        chromiumSandbox: true,
        env: helperEnvironment(),
        timeout: 60000,
        handleSIGINT: false,
        handleSIGTERM: false,
        handleSIGHUP: false,
      })
    } catch {
      /* Try another installed channel without exposing local paths. */
    }
  }
  throw Error(
    'Could not start Edge or Chrome. Install a browser or run npx playwright-core install chromium.',
  )
}

// Executed as a fixed read-only DOM query. The model never supplies selectors,
// script or an element index from an earlier page. Keep the actual handles.
function observePage() {
  const clean = (s, n = 120) =>
    String(s ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, n)
  const refs = []
  const elements = []
  const selector =
    'input, textarea, select, a[href], button, summary, [contenteditable="true"], [role="button"], [role="link"], [role="textbox"], [role="checkbox"], [role="tab"], [role="combobox"], [role="menuitem"]'
  const candidates = document.querySelectorAll(selector)
  for (const el of candidates) {
    if (elements.length >= 90) break
    if (
      el.matches(':disabled,[aria-disabled=true],[type=hidden],[type=file],[type=password]') ||
      el.closest('[inert],[aria-hidden=true]')
    )
      continue
    const r = el.getBoundingClientRect()
    if (
      r.width < 2 ||
      r.height < 2 ||
      r.bottom <= 0 ||
      r.top >= innerHeight ||
      r.right <= 0 ||
      r.left >= innerWidth
    )
      continue
    const css = getComputedStyle(el)
    if (css.visibility !== 'visible' || css.opacity === '0' || css.pointerEvents === 'none')
      continue
    const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2
    const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2
    if (!el.contains(document.elementFromPoint(x, y))) continue
    const kind = el.localName === 'input' ? el.type : el.getAttribute('role') || el.localName
    const name = clean(
      el.getAttribute('aria-label') ||
        el.labels?.[0]?.innerText ||
        el.placeholder ||
        el.innerText ||
        el.title ||
        el.name ||
        el.getAttribute('alt') ||
        el.querySelector('img')?.alt ||
        el.value,
    )
    const item = { id: refs.length + 1, kind, name }
    if (el.matches('input:required:invalid,textarea:required:invalid,select:required:invalid'))
      item.needsInput = true
    if (el.form && el.matches('button,input') && ['submit', 'image'].includes(el.type)) {
      item.submit = true
      if (!el.formNoValidate && !el.form.noValidate && el.form.matches(':invalid'))
        item.formInvalid = true
    }
    if (el.matches('input,textarea,select') && el.value) item.value = clean(el.value, 180)
    if (el.matches('input[type=checkbox],input[type=radio]')) item.checked = el.checked
    if (el.localName === 'select')
      item.options = Array.from(el.options)
        .slice(0, 25)
        .map((o) => clean(o.label, 60))
    if (el === document.activeElement) item.focused = true
    refs.push(el)
    elements.push(item)
  }
  const lines = []
  if (document.body) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    let count = 0,
      size = 0
    for (
      let node = walker.nextNode();
      node && count++ < 10000 && size < 4000;
      node = walker.nextNode()
    ) {
      const text = clean(node.textContent, 450)
      if (
        !text ||
        node.parentElement?.closest('script,style,noscript,select,[hidden],[aria-hidden=true]')
      )
        continue
      range.selectNodeContents(node)
      const r = range.getBoundingClientRect()
      if (
        !r.width ||
        !r.height ||
        r.bottom < 0 ||
        r.top >= innerHeight ||
        r.right < 0 ||
        r.left >= innerWidth
      )
        continue
      if (getComputedStyle(node.parentElement).visibility !== 'visible') continue
      lines.push(text)
      size += text.length
    }
  }
  return {
    refs,
    state: {
      title: clean(document.title, 140),
      text: lines.join(' ').slice(0, 4000),
      elements,
      scrollY: Math.round(scrollY),
      canScrollDown: scrollY + innerHeight < document.documentElement.scrollHeight - 2,
    },
  }
}

async function inspect(page) {
  const bundle = await page.evaluateHandle(observePage)
  let refs
  try {
    const state = await bundle.evaluate((b) => b.state)
    refs = await bundle.getProperty('refs')
    const handles = await refs.getProperties()
    return { state, handles }
  } finally {
    await refs?.dispose()
    await bundle.dispose()
  }
}

const keys = { Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown' }
async function usable(handle, expected, action) {
  const activation =
    action.action === 'click' || (action.action === 'press' && action.key === 'Enter')
  const status = await handle.evaluate(
    (el, { expected, activation }) => {
      if (
        !el.isConnected ||
        el.matches(':disabled,[aria-disabled=true],[type=password],[type=file],[type=hidden]')
      )
        return false
      // A batch may fill fields before activating a button. Check validity at
      // activation time without firing the form's "invalid" event handlers.
      const submit = Boolean(
        el.form && el.matches('button,input') && ['submit', 'image'].includes(el.type),
      )
      if (submit !== Boolean(expected.submit)) return false
      if (
        activation &&
        submit &&
        !el.formNoValidate &&
        !el.form.noValidate &&
        el.form.matches(':invalid')
      )
        return 'incomplete'
      const label =
        el.getAttribute('aria-label') ||
        el.labels?.[0]?.innerText ||
        el.placeholder ||
        el.innerText ||
        el.title ||
        el.name ||
        el.getAttribute('alt') ||
        el.querySelector('img')?.alt ||
        el.value
      const kind = el.localName === 'input' ? el.type : el.getAttribute('role') || el.localName
      return (
        expected.kind === kind &&
        String(label ?? '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 120) === expected.name
      )
    },
    { expected, activation },
  )
  if (status === 'incomplete')
    throw Error('Complete the required fields before submitting this form.')
  return status
}

export async function openBrowser({
  startUrl = '',
  headless = false,
  signal,
  launch = launchBrowser,
} = {}) {
  signal?.throwIfAborted()
  const address = startUrl ? webAddress(startUrl) : practice
  const browser = await launch({ headless })
  const ended = new AbortController()
  let closing
  function close() {
    // Windows can keep a dead Chromium process handle around. Let Playwright
    // reap it in the background without holding the UI's Stop response.
    if (!closing)
      closing = Promise.race([
        browser.close().catch(() => {}),
        delay(2500, undefined, { ref: false }),
      ])
    return closing
  }
  const abort = () => close()
  function fail(message) {
    if (!ended.signal.aborted) ended.abort(Error(message))
  }
  browser.on('disconnected', () => fail('Browser closed'))
  signal?.addEventListener('abort', abort, { once: true })
  try {
    signal?.throwIfAborted()
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
      acceptDownloads: false,
      serviceWorkers: 'block',
      permissions: [],
      ignoreHTTPSErrors: false,
    })
    context.setDefaultTimeout(3500)
    context.setDefaultNavigationTimeout(22000)
    const html = await readFile(new URL('../web/practice.html', import.meta.url), 'utf8')
    await context.route('**/*', async (route) => {
      const url = route.request().url()
      if (url === practice)
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
      try {
        webAddress(url)
      } catch {
        return route.abort('blockedbyclient')
      }
      return route.continue()
    })
    let page, observedPage, observedUrl, elements, handles, capture
    context.on('page', (p) => {
      page = p
      p.on('close', () => {
        if (page === p) {
          page = context
            .pages()
            .filter((q) => q !== p && !q.isClosed())
            .at(-1)
          if (!page) fail('Browser closed')
        }
      })
      p.on('dialog', async (dialog) => {
        fail('Browser dialog needs your attention')
        await dialog.dismiss().catch(() => {})
      })
      p.on('download', (item) => {
        void item.cancel().catch(() => {})
        fail('Downloads require manual handling')
      })
      p.on('filechooser', () => fail('File selection requires manual handling'))
    })
    const initial = await context.newPage()
    try {
      await initial.goto(address, { waitUntil: 'domcontentloaded' })
    } catch {
      throw Error('Could not open the start page. Check the URL and connection.')
    }
    const capturePage = (vision) =>
      page.screenshot({
        ...(vision ? { type: 'png' } : { type: 'jpeg', quality: 72 }),
        timeout: 5500,
        caret: 'hide',
      })
    function ensure() {
      signal?.throwIfAborted()
      ended.signal.throwIfAborted()
      if (!page || page !== observedPage || observedUrl !== page.url())
        throw Error('The page changed. Start a fresh task.')
    }
    async function read(vision = false) {
      signal?.throwIfAborted()
      ended.signal.throwIfAborted()
      if (handles) await Promise.all([...handles.values()].map((h) => h.dispose().catch(() => {})))
      observedPage = page
      await page.waitForLoadState('domcontentloaded', { timeout: 12000 })
      observedUrl = page.url()
      const url =
        observedUrl === practice
          ? 'practice'
          : webAddress(observedUrl).split(/[?#]/)[0].slice(0, 250)
      const snapshot = await inspect(page)
      handles = snapshot.handles
      elements = snapshot.state.elements
      capture = await capturePage(vision)
      ensure()
      return {
        ...viewport,
        mode: 'browser',
        url,
        ...snapshot.state,
        mime: vision ? 'image/png' : 'image/jpeg',
        data: capture.toString('base64'),
      }
    }
    async function pointEligible(d) {
      ensure()
      const valid = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y)
        const button = el?.closest('button,input')
        if (
          button?.form &&
          ['submit', 'image'].includes(button.type) &&
          !button.formNoValidate &&
          !button.form.noValidate &&
          button.form.matches(':invalid')
        )
          return false
        return (
          !!el &&
          el !== document.documentElement &&
          el !== document.body &&
          !el.closest('input[type=file],input[type=password]')
        )
      }, d)
      ensure()
      return valid
    }
    async function apply(d, actionSignal) {
      actionSignal?.throwIfAborted()
      ensure()
      let handle
      if (d.id !== undefined) {
        handle = handles?.get(String(d.id - 1))?.asElement()
        if (!handle || !(await usable(handle, elements[d.id - 1], d)))
          throw Error('Browser target changed')
        ensure()
        actionSignal?.throwIfAborted()
      }
      switch (d.action) {
        case 'fill':
          await handle.fill(d.text)
          break
        case 'select':
          await handle.selectOption({ label: d.label })
          break
        case 'press':
          await handle.press(keys[d.key] ?? d.key)
          break
        case 'click':
          if (handle) await handle.click()
          else {
            const current = await capturePage(true)
            if (
              !current.equals(capture) &&
              changedTarget(PNG.sync.read(capture), PNG.sync.read(current), d)
            )
              throw Error('Browser target changed')
            if (!(await pointEligible(d))) throw Error('Protected field')
            ensure()
            actionSignal?.throwIfAborted()
            await page.mouse.click(d.x, d.y)
          }
          break
        case 'scroll':
          await page.mouse.move(640, 400)
          ensure()
          actionSignal?.throwIfAborted()
          await page.mouse.wheel(0, d.amount * 110)
          break
        case 'back':
          await page.goBack({ waitUntil: 'domcontentloaded' })
          break
        default:
          throw Error('Unsupported browser operation')
      }
    }
    return {
      read,
      apply,
      pointEligible,
      signal: ended.signal,
      close,
      detach() {
        signal?.removeEventListener('abort', abort)
        signal = undefined
      },
    }
  } catch (e) {
    signal?.removeEventListener('abort', abort)
    await close()
    signal?.throwIfAborted()
    throw e
  }
}
