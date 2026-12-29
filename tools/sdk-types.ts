import { desktop, taskEvents, FrameDecoder, providerFromEnv, type Provider } from 'deskpilot-local'

const session = desktop('demo')
const planner: Provider = {
  name: 'example',
  origin: 'local',
  plan({ shot }) {
    return shot.active ? { action: 'done', message: 'OK' } : { action: 'click', x: 50, y: 100 }
  },
}
const ready = await session('screenshot')
await session('click', { x: ready.width / 2, y: ready.height / 2 })
// @ts-expect-error Invalid key
await session('press', { key: 'F9' })
// @ts-expect-error Coordinates are required
await session('move', { x: 10 })
const decoder = new FrameDecoder()
for await (const frame of session.frames()) decoder.push(frame)
for await (const event of taskEvents(session, providerFromEnv({}), { task: 'Read' })) {
  if (event.type === 'done') console.log(event.message)
}
await session.live(planner, { task: 'Focus', limit: 4 }, (event) => {
  if (event.type === 'sample') decoder.push(event.frame)
})
