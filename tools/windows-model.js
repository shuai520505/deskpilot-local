// Only called by the optional Windows test on a disposable GitHub-hosted VM.
// The loopback service receives the fixture's controls, never a desktop image.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { writeFile, unlink } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { helperEnvironment } from '../src/platform.js'
import { connectModel } from '../src/model-settings.js'
import { automate } from '../src/automation.js'
import { openBrowser } from '../src/browser.js'

async function verifyBrowser(provider, signal) {
  const driver = await openBrowser({ headless: true, signal })
  const applied = []
  let final
  try {
    const result = await automate({
      driver,
      provider: {
        plan(context, stop) {
          assert.equal(context.shot.url, 'practice')
          assert.ok(!('data' in context.shot))
          return provider.plan(context, stop)
        },
      },
      options: {
        task: '在新任务输入框填入“买茶”，点击添加。清单中出现“买茶”后报告完成。',
        goal: { kind: 'item', value: '买茶' },
        target: 'browser',
        revision: 'ci',
        vision: false,
        limit: 6,
      },
      signal,
      emit: async (event) => {
        if (event.type === 'applied') applied.push(event.action)
        final = event
      },
    })
    assert.equal(result, 'done')
    assert.equal(final.proof, 'item')
    assert.deepEqual(applied, ['fill', 'click'])
    assert.deepEqual((await driver.read()).items, ['买茶'])
    console.log('Qwen3.5-0.8B browser fill and click verified, one item, calls', final.calls)
  } finally {
    await driver.close()
  }
}

export async function runModel(send) {
  assert.equal(process.env.GITHUB_ACTIONS, 'true')
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted')
  const cwd = resolve('.local/ci-inference')
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise((resolve) => socket.close(resolve))
  const endpoint = 'http://127.0.0.1:' + port
  const key = randomBytes(32).toString('hex')
  const file = join(cwd, 'temporary-key')
  await writeFile(file, key, { flag: 'wx', mode: 0o600 })
  let child
  try {
    const signal = AbortSignal.timeout(190000)
    child = spawn(
      join(cwd, 'engine', 'llama-server.exe'),
      [
        '--offline',
        '--no-webui',
        '--host',
        '127.0.0.1',
        '--port',
        String(port),
        '--api-key-file',
        file,
        '-m',
        'model.gguf',
        '-a',
        'qwen3.5-0.8b',
        '-c',
        '4096',
        '-t',
        '4',
        '-np',
        '1',
        '--reasoning',
        'off',
        '--temp',
        '0',
        '--n-predict',
        '256',
        '--no-warmup',
      ],
      { cwd, env: helperEnvironment(), windowsHide: true, stdio: 'ignore' },
    )
    await once(child, 'spawn')
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null) throw Error('Local inference server exited')
      if ((await fetch(endpoint + '/health', { signal }).catch(() => null))?.ok) break
      await delay(500, undefined, { signal })
    }
    const { provider } = await connectModel(
      { endpoint, key, model: 'qwen3.5-0.8b', format: 'chat', vision: false },
      signal,
    )
    const driver = {
      signal,
      async read() {
        const frame = await send({ action: 'inspect' })
        return { ...frame, mode: 'window', mime: 'image/jpeg' }
      },
      async apply(action) {
        assert.equal((await send(action)).sent, true)
      },
    }
    const actions = []
    let value
    const result = await automate({
      driver,
      provider: {
        plan(context, stop) {
          assert.ok(!('data' in context.shot))
          value = context.shot.elements.find((e) => e.kind === 'Edit')?.value
          return provider.plan(context, stop)
        },
      },
      options: {
        task: 'Click the Task field once and type exactly Tea. When the field contains Tea, finish.',
        target: 'window',
        revision: 'ci',
        vision: false,
        limit: 6,
      },
      signal,
      emit: async (event) => {
        if (event.type === 'applied') actions.push(event.action)
        if (event.type === 'proposal' || event.type === 'done')
          console.log(
            'Qwen3.5-0.8B',
            event.step,
            event.action || event.type,
            event.modelMs ?? event.ms ?? 'batch',
          )
      },
    })
    assert.equal(result, 'done')
    assert.deepEqual(actions, ['click', 'type_text'])
    assert.equal(value, 'Tea')
    console.log('The local model clicked the Windows editor, entered Tea, and observed the result.')
    await verifyBrowser(provider, signal)
  } finally {
    if (child?.pid && child.exitCode === null) child.kill()
    await unlink(file)
  }
}
