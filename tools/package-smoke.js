// Install the actual tarball outside the checkout. A missing asset or an
// undeclared dependency must not be silently supplied by the parent's modules.
import { mkdtemp, writeFile, rm, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'

const prefix = resolve(tmpdir())
const temp = await mkdtemp(join(prefix, 'deskpilot-install-'))
const npm = process.env.npm_execpath
assert.ok(npm, 'Run with npm run test:package')
function node(args, cwd = temp) {
  return execFileSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 180000,
  })
}
try {
  const [packed] = JSON.parse(
    node([npm, 'pack', '--json', '--pack-destination', temp], process.cwd()),
  )
  for (const { path } of packed.files) {
    if (
      !/^(src\/|web\/|native\/|examples\/|docs\/|desktop\.js$|index\.js$|package\.json$|LICENSE$|[A-Z.\-a-z]+\.md$)/.test(
        path,
      )
    )
      throw Error('Unexpected package file: ' + path)
    assert.doesNotMatch(path, /\.exe$|\.pyc$|\.env|\.log$/)
  }
  await writeFile(join(temp, 'package.json'), '{"private":true,"type":"module"}')
  node([
    npm,
    'install',
    '--ignore-scripts',
    '--prefer-offline',
    '--no-audit',
    '--no-fund',
    join(temp, packed.filename),
  ])
  const root = join(temp, 'node_modules', 'deskpilot-local')
  await access(
    join(
      temp,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'deskpilot.cmd' : 'deskpilot',
    ),
  )
  assert.equal(node([join(root, 'index.js'), '--version']).trim(), packed.version)
  const events = node([join(root, 'index.js'), 'task', 'demo', 'Type Hello'])
    .trim()
    .split('\n')
    .map(JSON.parse)
  assert.equal(events.at(-1).type, 'done')
  node([join(root, 'examples', 'mcp.js')])
  node([join(root, 'examples', 'stream.js')])
  const code = [
    "import {startConsole,desktop} from 'deskpilot-local'",
    'const app=await startConsole()',
    'try {',
    "for(const url of ['/','/app.js','/style.css','/icon.svg','/voice.js','/display.woff2','/mono.woff2']) {",
    'const r=await fetch(app.origin+url)',
    "if(!r.ok || (await r.arrayBuffer()).byteLength===0) throw Error('Missing '+url)",
    '}',
    "if((await desktop()('screenshot')).width!==480) throw Error('Invalid demo screen')",
    '} finally {app.close()}',
    "const agent=await startConsole({mode:'agent'})",
    'try {',
    "for(const path of ['/','/workbench.css','/workbench.js']) {",
    'const resp=await fetch(agent.origin+path)',
    'const contents=await resp.text()',
    'if(!resp.ok || !contents.length)throw Error("Missing "+path)',
    'if(path==="/" && !contents.includes(\'id="goal-kind"\'))throw Error("Missing finish conditions")',
    '}',
    '} finally {agent.close()}',
  ].join('\n')
  node(['--input-type=module', '-e', code])
  await access(join(root, 'native', 'WindowTarget.cs'))
  await access(join(root, 'web', 'practice.html'))
  for (const file of ['browser-process.js', 'outcome.js', 'recovery.js'])
    await access(join(root, 'src', file))
  console.log(
    'Clean installation passed:',
    packed.filename,
    packed.files.length,
    'files,',
    packed.size,
    'bytes',
  )
} finally {
  if (dirname(temp) === prefix && temp.startsWith(join(prefix, 'deskpilot-install-')))
    await rm(temp, { recursive: true, force: true, maxRetries: 3 })
}
