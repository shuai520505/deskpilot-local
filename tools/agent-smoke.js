import { strict as assert } from 'node:assert'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBrowser } from '../src/browser.js'
import { closeBrowser } from '../src/browser-process.js'
import { startConsole } from '../src/console.js'

// CI uses an authenticated loopback fixture. A caller can also inject a real
// local model with the same API and run exactly the same UI path.
export async function exercise(settings, { screens, visible = false } = {}) {
  const app = await startConsole({ mode: 'agent', headless: !visible })
  let browser
  try {
    browser = await launchBrowser({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' })
    page.setDefaultTimeout(20000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const el = (id) => page.locator('#' + id)
    const save = async (name) => {
      if (!screens) return
      await mkdir(screens, { recursive: true })
      await page.screenshot({ path: join(screens, name + '.png'), fullPage: true })
    }
    await page.goto(app.url, { waitUntil: 'domcontentloaded' })
    await page.getByText('本机服务在线', { exact: true }).waitFor()
    assert.ok(!page.url().includes('#'))
    assert.equal(await el('run').isEnabled(), false)
    await save('agent-zh')
    for (const width of [320, 375, 600, 750, 840, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 940 })
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
          .slice(0, 10)
          .map((el) => el.id || el.className || el.tagName),
      )
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow at ' + width + ': ' + overflow.join(','),
      )
      if (width === 375) await save('agent-375')
    }
    await el('language').click()
    await page.getByText('Local server online', { exact: true }).waitFor()
    await save('agent-en')
    if (await el('desktop').isEnabled()) {
      await el('desktop').click()
      assert.equal(await el('vision').isChecked(), false)
      assert.equal(await el('run').isEnabled(), false)
      assert.match(await el('scope').textContent(), /entire primary display/)
      await el('browser').click()
    }
    await el('endpoint').fill(settings.endpoint)
    await el('model-id').fill(settings.model)
    await el('format').selectOption(settings.format)
    if (settings.vision) await el('vision').check()
    await el('api-key').fill(settings.key)
    await el('connect').click()
    await page.locator('#connected:visible,#notice:visible').first().waitFor({ timeout: 70000 })
    assert.equal(await el('notice').textContent(), '')
    assert.equal(await el('api-key').inputValue(), '')
    assert.equal(await el('model-name').textContent(), settings.model)
    const leaked = await page.evaluate(
      (key) =>
        JSON.stringify([localStorage, sessionStorage, document.documentElement.outerHTML]).includes(
          key,
        ),
      settings.key,
    )
    assert.equal(leaked, false)
    console.log('Connection, locale and private key handling passed')
    await el('example').click()
    assert.equal(await el('goal-kind').inputValue(), 'item')
    assert.equal(await el('goal-value').inputValue(), 'Buy tea')
    await el('run').click()
    await page.locator('#result:visible,#notice:visible').first().waitFor({ timeout: 280000 })
    assert.equal(await el('notice').textContent(), '')
    const report = await el('log').innerText()
    assert.match(report, /Fill/)
    assert.match(report, /Click/)
    assert.match(report, /Completed/)
    assert.match(report, /Exactly one matching list item/)
    if (settings.model === 'fixture') assert.match(await el('counter').textContent(), /^2 \/ /)
    assert.ok(await el('frame').isVisible())
    await el('release').waitFor()
    await page.waitForFunction(() => !document.getElementById('language').disabled)
    await save('agent-result')
    await el('language').click()
    assert.equal(await el('stage').textContent(), '已完成')
    if (settings.model === 'fixture') {
      await el('resume').check()
      await el('task').fill('Check the item')
      assert.equal(await el('goal-kind').inputValue(), 'auto')
      assert.equal(await el('goal-value').inputValue(), '')
      await el('run').click()
      await page.locator('#result:visible,#notice:visible').first().waitFor({ timeout: 60000 })
      assert.equal(await el('notice').textContent(), '')
      assert.equal(await el('result').textContent(), 'Checked')
      await page.waitForFunction(() => !document.getElementById('run').disabled)
      async function runAgain(task, stage) {
        await el('task').fill(task)
        await el('run').click()
        await page.waitForFunction(
          (value) =>
            document.getElementById('stage').textContent === value &&
            !document.getElementById('run').disabled,
          stage,
        )
        assert.equal(await el('notice').textContent(), '')
      }
      await el('goal-kind').selectOption('item')
      await el('goal-value').fill('Buy tea')
      await runAgain('Check the current list', '已完成')
      assert.match(await el('counter').textContent(), /^0 \/ /)
      assert.match(await el('result').textContent(), /条件已满足/)
      await el('goal-kind').selectOption('text')
      await el('goal-value').fill('Local-only target')
      await runAgain('Report a premature claim', '待核实')
      assert.match(await el('result').textContent(), /没有观察到/)
      await el('goal-kind').selectOption('read')
      await runAgain('Read the item', '只读回答')
      assert.equal(await el('result').textContent(), 'Buy tea')
      await runAgain('Attempt input in read mode', '待核实')
      assert.match(await el('result').textContent(), /只读模式/)
      await el('goal-kind').selectOption('auto')
      console.log(
        'Local finish condition, unverified claim, read-only answer and blocked input passed',
      )
      await el('task').fill('Pause until stopped')
      await el('run').click()
      await page.waitForFunction(
        () => document.getElementById('stage').textContent === '模型决策中',
      )
      await page.keyboard.press('Escape')
      await page.waitForFunction(
        () =>
          document.getElementById('stage').textContent === '已停止' &&
          document.getElementById('stop').disabled,
      )
      assert.equal(await el('release').isVisible(), false)
    }
    await el('disconnect').click()
    await el('connect').waitFor()
    assert.equal(await el('api-key').inputValue(), '')
    assert.equal(errors.length, 0, errors.join(' | '))
    console.log('Browser task verified through the console:', report.split('\n').slice(-6))
  } finally {
    app.close()
    await closeBrowser(browser)
  }
}

async function fixture() {
  const key = randomBytes(24).toString('hex')
  const state = { observations: 0, verified: false, checked: false }
  const service = createServer(async (req, res) => {
    if (req.headers.authorization !== 'Bearer ' + key) {
      res.writeHead(401)
      res.end()
      return
    }
    const chunks = []
    for await (const part of req) chunks.push(part)
    const body = JSON.parse(Buffer.concat(chunks))
    assert.ok(!JSON.stringify(body).includes(key))
    const input = body.messages.at(-1).content
    const reply = (value) =>
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }))
    if (!input.startsWith('Task:')) return reply({ action: 'done', message: 'OK' })
    state.observations++
    const shot = JSON.parse(
      input
        .split('\n')
        .find((s) => s.startsWith('Current screen: '))
        .slice('Current screen: '.length),
    )
    const item = shot.elements.find((el) => el.kind === 'checkbox' && el.name.includes('Buy tea'))
    assert.ok(!input.includes('Local-only target'))
    if (input.includes('Report a premature claim'))
      return reply({ action: 'done', message: 'All done' })
    if (input.includes('Read the item')) return reply({ action: 'done', message: 'Buy tea' })
    if (input.includes('Attempt input in read mode')) return reply({ action: 'click', id: item.id })
    if (input.includes('Pause until stopped')) return
    if (input.includes('Check the item')) {
      state.verified = Boolean(item)
      if (!item.checked) return reply({ action: 'click', id: item.id })
      state.checked = true
      return reply({ action: 'done', message: 'Checked' })
    }
    if (item) {
      return reply({ action: 'done', message: 'Added Buy tea' })
    }
    const field = shot.elements.find((el) => el.kind === 'text')
    const add = shot.elements.find((el) => el.kind === 'button')
    assert.equal(field.needsInput, true)
    assert.equal(add.submit, true)
    assert.equal(add.formInvalid, true)
    if (state.observations === 1) return reply({ action: 'click', id: add.id })
    reply({
      actions: [
        { action: 'fill', id: field.id, text: 'Buy tea' },
        { action: 'click', id: add.id },
      ],
    })
  })
  service.listen(0, '127.0.0.1')
  await once(service, 'listening')
  try {
    await exercise(
      {
        endpoint: 'http://127.0.0.1:' + service.address().port + '/v1',
        format: 'chat',
        model: 'fixture',
        key,
      },
      {
        screens: process.argv.includes('--screens') ? '.local/screens' : undefined,
        visible: process.env.RUNNER_ENVIRONMENT === 'github-hosted' && process.platform === 'win32',
      },
    )
    assert.ok(state.verified && state.checked)
    assert.ok(state.observations >= 4)
    console.log('Fresh context, resume and cancellation verified')
  } finally {
    service.closeAllConnections()
    service.close()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await fixture()
