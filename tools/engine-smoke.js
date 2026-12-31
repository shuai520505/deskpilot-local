// Real Chromium, synthetic local form and deterministic plans. Measure the
// number of planning calls separately from machine-dependent elapsed times.
import assert from 'node:assert/strict'
import { automate } from '../src/automation.js'
import { openBrowser, launchBrowser } from '../src/browser.js'

const html = `<!doctype html>
<html lang="en"><title>Local order draft</title>
<style>body{font:18px system-ui} label{display:block;margin:20px} input,textarea,select,button{font:inherit}</style>
<form>
<label>Name <input name="name" required></label>
<label>Size <select aria-label="Size" name="size" required><option value="">Pick</option><option>Small</option><option>Large</option></select></label>
<label>Wrap <input type="checkbox" name="wrap" required></label>
<label>Note <textarea name="note" required></textarea></label>
<label>City <input name="city" required></label>
<button type="submit">Review</button>
</form>
<p style="opacity:0">Do not count invisible text</p>
<output></output>
<script>
 const form=document.querySelector('form')
 let submitted=0,edited=0
 form.addEventListener('input',()=>edited++)
 form.addEventListener('submit',e=>{
  e.preventDefault()
  submitted++
  document.querySelector('output').textContent='Draft prepared'
 })
</script></html>`

let page
const signal = AbortSignal.timeout(300000)
const startup = performance.now()
async function launch({ signal }) {
  const browser = await launchBrowser({ headless: true, signal })
  console.log('Browser process ready after', Math.round(performance.now() - startup), 'ms')
  const createContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await createContext(options)
    const createPage = context.newPage.bind(context)
    context.newPage = async () => {
      page = await createPage()
      console.log('Blank page ready after', Math.round(performance.now() - startup), 'ms')
      page.on('pageerror', (error) => console.error('Test page error', error.message))
      page.on('requestfailed', (request) =>
        console.error('Test page request failed', request.failure()?.errorText),
      )
      await page.route('https://deskpilot.invalid/practice', (route) =>
        route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }),
      )
      return page
    }
    return context
  }
  return browser
}
const driver = await openBrowser({ launch, signal })
const values = [
  { action: 'fill', text: 'Ada' },
  { action: 'select', label: 'Large' },
  { action: 'check', checked: true },
  { action: 'fill', text: 'Gift' },
  { action: 'fill', text: 'Shanghai' },
  { action: 'click' },
].map((a, i) => ({ ...a, id: i + 1 }))
const options = {
  task: 'Prepare the draft',
  target: 'browser',
  revision: 'local',
  limit: 9,
  goal: { kind: 'text', value: 'Draft prepared' },
}

async function run(mode) {
  await page.reload()
  const events = []
  let calls = 0
  const start = performance.now()
  const result = await automate({
    driver,
    signal,
    options,
    provider: {
      async plan({ shot, history, instructions }) {
        calls++
        assert.ok(!('data' in shot))
        assert.ok(!shot.text.includes('Do not count invisible text'))
        if (mode === 'single') return values[calls - 1]
        if (mode === 'replace') {
          if (calls === 1) {
            await page.evaluate(() => {
              const form = document.querySelector('form')
              form.querySelector('input').addEventListener(
                'input',
                () => {
                  const select = form.querySelector('select')
                  const fresh = select.cloneNode(true)
                  select.replaceWith(fresh)
                  const inserted = document.createElement('input')
                  inserted.setAttribute('aria-label', 'Reference')
                  form.prepend(inserted)
                },
                { once: true },
              )
            })
          } else {
            assert.match(instructions, /BEFORE input/)
            assert.equal(history.length, 1)
            assert.equal(shot.elements[1].value, 'Ada')
            assert.equal(shot.elements[0].name, 'Reference')
            return { actions: values.slice(1).map((a) => ({ ...a, id: a.id + 1 })) }
          }
        }
        return { actions: values }
      },
    },
    emit: async (event) => events.push(event),
  })
  const duration = Math.round(performance.now() - start)
  const end = events.at(-1)
  assert.equal(result, 'done')
  assert.equal(end.proof, 'text')
  assert.equal(end.actions, 6)
  assert.equal(end.calls, calls)
  assert.equal(end.recoveries, mode === 'replace' ? 1 : 0)
  const state = await page.evaluate(() => ({
    data: [...new FormData(document.querySelector('form'))],
    submitted,
    edited,
  }))
  assert.deepEqual(state.data, [
    ['name', 'Ada'],
    ['size', 'Large'],
    ['wrap', 'on'],
    ['note', 'Gift'],
    ['city', 'Shanghai'],
  ])
  assert.equal(state.submitted, 1)
  assert.equal(state.edited, 5)
  console.log(mode, {
    calls,
    duration,
    actions: end.actions,
    recoveries: end.recoveries,
    submissions: state.submitted,
  })
  return calls
}
try {
  assert.equal(await run('single'), 6)
  assert.equal(await run('batch'), 1)
  assert.equal(await run('replace'), 2)
  await page.reload()
  const initial = await driver.read(false)
  assert.equal(initial.elements[5].formInvalid, true)
  await assert.rejects(driver.apply({ action: 'click', id: 6 }, signal), /required fields/)
  assert.equal(await page.evaluate(() => submitted), 0)
  await page.evaluate(() => {
    const form = document.createElement('form')
    document.body.append(form)
    form.append(document.querySelector('label'))
  })
  await assert.rejects(driver.apply(values[0], signal), /target changed/)
  assert.equal(await page.evaluate(() => document.querySelector('[name=name]').value), '')
  await page.reload()
  await page.evaluate(() => {
    const field = document.querySelector('input')
    field.removeAttribute('name')
    field.value = 'local private text'
    field.parentNode.replaceWith(field)
  })
  const noLabel = await driver.read(false)
  assert.equal(noLabel.elements[0].name, '')
  assert.ok(!noLabel.text.includes('local private text'))
  console.log('Real form checks passed')
} finally {
  await driver.close()
}
