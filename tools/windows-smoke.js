import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { dirname, join } from 'node:path'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

assert.equal(process.platform, 'win32')
assert.equal(process.env.GITHUB_ACTIONS, 'true')
assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted')
const { Window } = createRequire(import.meta.url)('node-screenshots')
const exe = join(process.env.RUNNER_TEMP, 'DeskPilotFixture.exe')
const compiler = join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe')
execFileSync(compiler, [
  '/nologo',
  '/target:exe',
  '/main:WindowsFixture',
  '/out:' + exe,
  '/reference:System.Web.Extensions.dll',
  '/reference:System.Drawing.dll',
  '/reference:System.Windows.Forms.dll',
  ...['UIAutomationClient', 'UIAutomationTypes', 'WindowsBase'].map(
    (name) => '/reference:' + join(dirname(compiler), 'WPF', name + '.dll'),
  ),
  join('native', 'Native.cs'),
  join('native', 'WindowTarget.cs'),
  join('native', 'Windows.cs'),
  join('tools', 'WindowsFixture.cs'),
])
const model = process.argv.includes('--model')
const child = spawn(exe, model ? ['--model'] : [], {
  stdio: ['pipe', 'pipe', 'inherit'],
  timeout: model ? 260000 : 60000,
})
const ended = once(child, 'exit')
const reader = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
let verified = false
let modelVerified = false
try {
  for await (const line of reader) {
    if (line === 'ready') {
      const target = Window.all().find(
        (w) => w.pid() === child.pid && w.title() === 'DeskPilot CI fixture',
      )
      assert.ok(target, 'Window enumeration should find the fixture')
      const image = await target.captureImage()
      assert.ok(image.width >= 400 && image.height >= 160)
      const png = await image.toPng()
      assert.equal(png.readUInt32BE(0), 0x89504e47)
      child.stdin.write('captured\n')
    }
    if (line === 'model-ready' && model) {
      const { runModel } = await import('./windows-model.js')
      await runModel(async (request) => {
        child.stdin.write(JSON.stringify(request) + '\n')
        const next = await reader.next()
        assert.ok(!next.done, 'Fixture unavailable')
        return JSON.parse(next.value)
      })
      modelVerified = true
      child.stdin.end('{"action":"done"}\n')
    }
    if (line === 'verified') verified = true
  }
  const [code] = await ended
  assert.equal(code, 0)
  assert.ok(verified)
  assert.equal(modelVerified, model)
  console.log(
    'Windows fixture capture, click, Unicode typing, focus guards and window-scoped input verified',
  )
} finally {
  if (child.exitCode === null) child.kill()
}
