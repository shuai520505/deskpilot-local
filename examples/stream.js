import { desktop, FrameDecoder } from 'deskpilot-local'

const session = desktop('demo')
const decoder = new FrameDecoder()
await session('click', { x: 240, y: 120 })
await session('type_text', { text: 'Hello' })
let sent = 0
for await (const frame of session.frames({ frames: 10, fps: 5 })) {
  const { width, height } = decoder.push(frame)
  sent += frame.data?.length ?? 0
  console.log(frame.seq, frame.kind, width, height)
}
const final = decoder.png()
console.log('Final PNG bytes:', final.length, 'Total base64 characters received:', sent)
