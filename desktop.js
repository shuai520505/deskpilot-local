import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import png from 'pngjs'
import { z } from 'zod'

const coord = z.number().int().min(0).max(65535)
export const tools = {
  screenshot: ['Get primary screen PNG and pixel dimensions. Origin is top left.', z.strictObject({})],
  click: ['Left click a pixel. Inspect a fresh screenshot first.', z.strictObject({x: coord, y: coord})],
  type_text: ['Insert literal text in the focused field.', z.strictObject({
    text: z.string().min(1).max(500).regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u)
  })],
  press: ['Press one key in the foreground window.', z.strictObject({
    key: z.enum(['Enter','Tab','Escape','Backspace','Left','Right','Up','Down'])
  })]
}

function simulated() {
  let active = false, value = ''
  return (action, args) => {
    const {x,y,key,text} = args
    const width = 480, height = 240
    if (action === 'click') {
      if (x >= width || y >= height) throw Error('Outside screen')
      active = x >= 60 && x < 420 && y >= 80 && y < 160
    }
    if (key === 'Escape') active = false
    if (key === 'Tab') active = !active
    if (active && key === 'Backspace') value = [...value].slice(0,-1).join('')
    if (text) {
      if (!active) throw Error('Click the teal field first')
      value = (value + text).slice(0,500)
    }
    const state = {mode:'demo', width, height, active, value}
    if (action !== 'screenshot') return state
    const frame = new png.PNG({width,height})
    function rect(x,y,w,h,color) {
      for (let j=y; j<y+h; j++)
        for (let i=x; i<x+w; i++) frame.data.writeUInt32BE(color,4*(j*width+i))
    }
    rect(0,0,width,height,0x102238ff)
    rect(60,80,360,80,active ? 0xffbd51ff : 0x30c6aeff)
    rect(64,84,352,72,0xffffffff)
    for (let i=0; i<Math.min(value.length,32); i++) rect(80+i*10,116,6,8,0x102238ff)
    return {...state, data:png.PNG.sync.write(frame).toString('base64')}
  }
}

export function desktop(mode) {
  if (!['demo','observe','control'].includes(mode)) throw Error('Invalid mode')
  const demo = simulated()
  let busy = false
  return async (action, input) => {
    if (!Object.hasOwn(tools,action)) throw Error('Unknown action')
    const args = tools[action][1].parse(input)
    if (mode === 'demo') return demo(action,args)
    if (mode === 'observe' && action !== 'screenshot') throw Error('Read only')
    if (process.platform !== 'win32') throw Error('Live mode requires Windows')
    if (busy) throw Error('A request is already pending')
    busy = true
    try {
      const payload = Buffer.from(JSON.stringify({action,...args})).toString('base64')
      const {stdout} = await promisify(execFile)(
        process.env.SystemRoot + '/System32/WindowsPowerShell/v1.0/powershell.exe',
        ['-NoProfile','-NonInteractive','-File',fileURLToPath(new URL('./windows.ps1',import.meta.url)),payload],
        {windowsHide:true,timeout:60000,maxBuffer:96*1024*1024})
      const result = JSON.parse(stdout)
      if (result.error) throw Error(result.error)
      return {mode,...result}
    } catch (e) {
      if (e.cmd) throw Error('Windows helper failed or timed out. Check PowerShell script permissions.')
      throw e
    } finally { busy = false }
  }
}
