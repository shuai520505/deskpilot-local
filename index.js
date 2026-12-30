#!/usr/bin/env node
import { writeFile, readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { desktop, tools } from './desktop.js'
import { ZodError } from 'zod'

const { version } = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'))
const stop = new AbortController()
process.once('SIGINT', () => stop.abort())
process.once('SIGTERM', () => stop.abort())
process.stdout.on('error', (e) => {
  if (e.code === 'EPIPE') stop.abort()
  else throw e
})

function parse(raw = '{}') {
  try {
    return JSON.parse(raw)
  } catch {
    throw Error('Expected a JSON object. Check shell quoting.')
  }
}

async function print(value) {
  stop.signal.throwIfAborted()
  if (!process.stdout.write(JSON.stringify(value) + '\n'))
    await once(process.stdout, 'drain', { signal: stop.signal })
}

async function main([
  command,
  mode = command === 'ui' ? 'agent' : 'demo',
  action,
  raw,
  file = 'frame.png',
]) {
  if (command === 'doctor') {
    const { diagnose } = await import('./src/doctor.js')
    const results = await diagnose()
    await print(results)
    if (results.issues.length) process.exitCode = 1
    return
  }
  if (command === 'ui') {
    const { startConsole } = await import('./src/console.js')
    const { providerFromEnv } = await import('./src/provider.js')
    const { url } = await startConsole({
      mode,
      version,
      provider: providerFromEnv(),
      port: Number(action ?? 0),
      signal: stop.signal,
    })
    console.log(
      'DeskPilot ' +
        version +
        ' · ' +
        mode +
        ' · Ctrl+C to stop\nOpen this private link on this computer. Do not share it.\n' +
        url,
    )
    return
  }
  if (command === 'task') {
    const { providerFromEnv } = await import('./src/provider.js')
    const { taskEvents } = await import('./src/agent.js')
    const provider = providerFromEnv()
    const run = desktop(mode, { destination: provider?.origin ?? 'the local demo' })
    const options = { task: action, limit: raw === undefined ? undefined : Number(raw) }
    for await (const event of taskEvents(run, provider, options, stop.signal)) {
      if (event.type === 'frame') continue
      await print(event)
      if (event.type === 'limit' || event.type === 'ask') process.exitCode = 2
    }
    return
  }
  const run = desktop(mode, {
    destination: command === 'serve' ? 'the MCP client and its model' : 'the local CLI',
  })
  if (command === 'serve') {
    const { serve } = await import('./src/mcp.js')
    return serve(run, version, stop.signal)
  }
  if (command === 'frames') {
    for await (const frame of run.frames(parse(action), stop.signal)) await print(frame)
    return
  }
  if (command === 'run') {
    const { data, ...state } = await run(action, parse(raw), stop.signal)
    if (data) {
      await writeFile(file, Buffer.from(data, 'base64'), { flag: 'wx', mode: 0o600 })
      state.file = file
    }
    return print(state)
  }
  if (command === '--version') return console.log(version)
  console.log(
    [
      'DeskPilot Local ' + version,
      'deskpilot doctor             Check local dependencies without a screenshot',
      'deskpilot ui [agent|MODE] [PORT]     Connect a model and run a browser or Windows task',
      'deskpilot serve [MODE]',
      'deskpilot run MODE ACTION [JSON] [new.png]',
      'deskpilot frames MODE [JSON]   Emit lossless NDJSON frames',
      'deskpilot task MODE "GOAL" [LIMIT]   Try task demo "Type Hello"',
      'Modes: demo (default), observe, control',
      'Actions: ' + Object.keys(tools).join(', '),
    ].join('\n'),
  )
  if (command && command !== '--help' && command !== '-h') process.exitCode = 1
}

try {
  await main(process.argv.slice(2))
} catch (e) {
  if (stop.signal.aborted) process.exitCode = 130
  else {
    console.error(
      'DeskPilot:',
      e instanceof ZodError
        ? e.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', ')
        : e.message,
    )
    process.exitCode = 1
  }
}
