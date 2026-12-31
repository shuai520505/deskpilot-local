import { readFile } from 'node:fs/promises'
import { isIP } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { changedTarget } from './live.js'
import { helperEnvironment } from './platform.js'
import { BeforeInputError } from './recovery.js'
import { launchManaged, closeBrowser } from './browser-process.js'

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

export async function launchBrowser({ headless = false, signal } = {}) {
  const channels = headless ? [undefined, 'chrome', 'msedge'] : ['chrome', undefined, 'msedge']
  for (const channel of channels) {
    try {
      return await launchManaged(
        chromium,
        {
          headless,
          channel,
          chromiumSandbox: true,
          env: helperEnvironment(),
          timeout: 60000,
          handleSIGINT: false,
          handleSIGTERM: false,
          handleSIGHUP: false,
        },
        signal,
      )
    } catch {
      signal?.throwIfAborted()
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
  const forms = new Map()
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
    if (
      css.visibility !== 'visible' ||
      css.opacity === '0' ||
      css.pointerEvents === 'none' ||
      (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
    )
      continue
    const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2
    const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2
    if (!el.contains(document.elementFromPoint(x, y))) continue
    const kind = el.localName === 'input' ? el.type : el.getAttribute('role') || el.localName
    const name = clean(
      el.getAttribute('aria-label') ||
        el.labels?.[0]?.innerText ||
        el.placeholder ||
        (!el.isContentEditable && !el.matches('textarea,select') && el.innerText) ||
        el.title ||
        el.name ||
        el.getAttribute('alt') ||
        el.querySelector('img')?.alt ||
        (el.matches('input[type=button],input[type=submit],input[type=reset]') ? el.value : ''),
    )
    const item = { id: refs.length + 1, kind, name }
    if (el.form) {
      if (!forms.has(el.form)) forms.set(el.form, forms.size + 1)
      item.form = forms.get(el.form)
    }
    if (el.isContentEditable) item.editable = true
    else if (el.readOnly || (kind === 'textbox' && !el.matches('input,textarea')))
      item.editable = false
    if (el.matches('input:required:invalid,textarea:required:invalid,select:required:invalid'))
      item.needsInput = true
    if (el.form && el.matches('button,input') && ['submit', 'image'].includes(el.type)) {
      item.submit = true
      if (!el.formNoValidate && !el.form.noValidate && el.form.matches(':invalid'))
        item.formInvalid = true
    }
    const current = el.isContentEditable
      ? el.innerText
      : el.matches('input,textarea,select')
        ? el.value
        : ''
    if (current) {
      item.value = current.slice(0, 240)
      if (current.length > 240) item.valueCut = true
    }
    if (el.matches('input[type=checkbox],input[type=radio]')) item.checked = el.checked
    else if (kind === 'checkbox' && ['true', 'false'].includes(el.getAttribute('aria-checked'))) {
      item.checked = el.getAttribute('aria-checked') === 'true'
      item.nativeCheckbox = false
    }
    if (el.localName === 'select')
      item.options = Array.from(el.options)
        .filter(
          (o) =>
            !o.matches(':disabled') && !o.closest('optgroup[disabled]') && o.label.length <= 120,
        )
        .slice(0, 25)
        .map((o) => o.label)
    if (el === document.activeElement) item.focused = true
    refs.push(el)
    elements.push(item)
  }
  const lines = []
  const rows = new Map()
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
        node.parentElement?.closest(
          'script,style,noscript,select,textarea,[contenteditable="true"],[hidden],[aria-hidden=true]',
        )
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
      const parent = node.parentElement
      if (
        !parent ||
        getComputedStyle(parent).visibility !== 'visible' ||
        (parent.checkVisibility &&
          !parent.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
      )
        continue
      const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2
      const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2
      if (!parent.contains(document.elementFromPoint(x, y))) continue
      lines.push(text)
      const row = parent.closest('li,[role="listitem"],tr,[role="row"]')
      if (row && !parent.closest('button,[role="button"]')) {
        if (!rows.has(row)) rows.set(row, [])
        rows.get(row).push(text)
      }
      size += text.length
    }
  }
  return {
    refs,
    forms: [...forms.keys()],
    state: {
      title: clean(document.title, 140),
      text: lines.join(' ').slice(0, 4000),
      items: Array.from(rows.values(), (parts) => parts.join(' ')).slice(0, 100),
      elements,
      scrollY: Math.round(scrollY),
      canScrollDown: scrollY + innerHeight < document.documentElement.scrollHeight - 2,
    },
  }
}

async function inspect(page) {
  const bundle = await page.evaluateHandle(observePage)
  let refs, forms
  try {
    const state = await bundle.evaluate((b) => b.state)
    refs = await bundle.getProperty('refs')
    forms = await bundle.getProperty('forms')
    const handles = await refs.getProperties()
    return { state, handles, forms: await forms.getProperties() }
  } finally {
    await refs?.dispose()
    await forms?.dispose()
    await bundle.dispose()
  }
}

const keys = { Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown' }
async function usable(handle, expected, action, form) {
  const activation =
    action.action === 'click' || (action.action === 'press' && action.key === 'Enter')
  const status = await handle.evaluate(
    (el, { expected, activation, op, labelToSelect, form }) => {
      if (
        !el.isConnected ||
        (el.form ?? null) !== form ||
        el.matches(':disabled,[aria-disabled=true],[type=password],[type=file],[type=hidden]') ||
        el.closest('[inert],[hidden],[aria-hidden=true]') ||
        (el.checkVisibility &&
          !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
      )
        return false
      if (op === 'fill' && (el.readOnly || !(el.matches('input,textarea') || el.isContentEditable)))
        return false
      if (op === 'check' && !el.matches('input[type=checkbox]')) return false
      if (
        op === 'select' &&
        (el.localName !== 'select' ||
          Array.from(el.options).filter(
            (o) =>
              o.label === labelToSelect &&
              !o.matches(':disabled') &&
              !o.closest('optgroup[disabled]'),
          ).length !== 1)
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
        (!el.isContentEditable && !el.matches('textarea,select') && el.innerText) ||
        el.title ||
        el.name ||
        el.getAttribute('alt') ||
        el.querySelector('img')?.alt ||
        (el.matches('input[type=button],input[type=submit],input[type=reset]') ? el.value : '')
      const kind = el.localName === 'input' ? el.type : el.getAttribute('role') || el.localName
      return (
        expected.kind === kind &&
        String(label ?? '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 120) === expected.name
      )
    },
    { expected, activation, op: action.action, labelToSelect: action.label, form: form ?? null },
  )
  if (status === 'incomplete') throw new BeforeInputError('incomplete')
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
  const browser = await launch({ headless, signal })
  const ended = new AbortController()
  const close = () => closeBrowser(browser)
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
    let page, observedPage, observedUrl, elements, handles, forms, capture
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
      if (!page || page !== observedPage || observedUrl !== page.url()) throw new BeforeInputError()
    }
    async function read(vision = false) {
      signal?.throwIfAborted()
      ended.signal.throwIfAborted()
      if (handles)
        await Promise.all(
          [...handles.values(), ...forms.values()].map((h) => h.dispose().catch(() => {})),
        )
      observedPage = page
      await page.waitForLoadState('domcontentloaded', { timeout: 12000 })
      observedUrl = page.url()
      const url =
        observedUrl === practice
          ? 'practice'
          : webAddress(observedUrl).split(/[?#]/)[0].slice(0, 250)
      const snapshot = await inspect(page)
      handles = snapshot.handles
      forms = snapshot.forms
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
    // Give reactive pages one short quiet period. Busy animations and background
    // tabs cannot hold up the next observation indefinitely.
    async function settle(stop) {
      stop.throwIfAborted()
      const current = page
      if (!current || current.isClosed()) return
      const quiet = current
        .evaluate(
          () =>
            new Promise((resolve) => {
              let timer
              const observer = new MutationObserver(reset)
              const deadline = setTimeout(finish, 320)
              function finish() {
                clearTimeout(timer)
                clearTimeout(deadline)
                observer.disconnect()
                resolve()
              }
              function reset() {
                clearTimeout(timer)
                timer = setTimeout(finish, 50)
              }
              observer.observe(document, {
                childList: true,
                attributes: true,
                characterData: true,
                subtree: true,
              })
              reset()
            }),
        )
        .catch(() => {})
      await Promise.race([quiet, delay(400, undefined, { signal: stop, ref: false })])
      stop.throwIfAborted()
    }
    async function apply(d, actionSignal) {
      actionSignal?.throwIfAborted()
      ensure()
      let handle
      if (d.id !== undefined) {
        handle = handles?.get(String(d.id - 1))?.asElement()
        const expected = elements?.[d.id - 1]
        const form = expected?.form && forms.get(String(expected.form - 1))
        if (
          !handle ||
          !expected ||
          (expected.form && !form) ||
          !(await usable(handle, expected, d, form))
        )
          throw new BeforeInputError()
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
        case 'check':
          await handle.setChecked(d.checked)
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
              throw new BeforeInputError()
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
      recheck: read,
      apply,
      settle,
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
