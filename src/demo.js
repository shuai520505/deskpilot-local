import png from 'pngjs'
import { scenery } from './scenery.js'
let wallpaper

export function memoryFrame(image, meta = {}) {
  const { width, height, data } = image
  return {
    width,
    height,
    meta,
    time: Date.now(),
    raw: () => data,
    png(rect) {
      if (!rect) return png.PNG.sync.write(image)
      const patch = new png.PNG({ width: rect.width, height: rect.height })
      png.PNG.bitblt(image, patch, rect.x, rect.y, rect.width, rect.height, 0, 0)
      return png.PNG.sync.write(patch)
    },
  }
}

export function simulated() {
  let active = false,
    value = ''
  const width = 480,
    height = 240
  let cursor = 0,
    pointer = null,
    wheel = 0
  const state = () => ({ mode: 'demo', width, height, active, value, cursor, pointer, wheel })
  function input(action, args) {
    const { x, y, key, text } = args
    if (x !== undefined) {
      if (x >= width || y >= height) throw Error('Outside screen')
      pointer = { x, y }
    }
    if (action === 'scroll') wheel += args.amount
    if (action === 'click' && args.button !== 'right') {
      active = x >= 60 && x < 420 && y >= 80 && y < 160
      cursor = [...value].length
    }
    if (key === 'Escape') active = false
    if (key === 'Tab') active = !active
    if (text && !active) throw Error('Click the teal field first')
    if (active) {
      const chars = [...value]
      if (key === 'Home') cursor = 0
      if (key === 'End') cursor = chars.length
      if (key === 'Left') cursor = Math.max(0, cursor - 1)
      if (key === 'Right') cursor = Math.min(chars.length, cursor + 1)
      if (key === 'Delete') chars.splice(cursor, 1)
      if (key === 'Backspace' && cursor > 0) chars.splice(--cursor, 1)
      const insert = key === 'Space' ? ' ' : text
      if (insert) {
        if (value.length + insert.length > 500) throw Error('Field is full')
        chars.splice(cursor, 0, ...insert)
        cursor += [...insert].length
      }
      value = chars.join('')
    }
    return state()
  }
  function capture(caret = false) {
    const frame = new png.PNG({ width, height })
    function rect(x, y, w, h, color) {
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) frame.data.writeUInt32BE(color, 4 * (j * width + i))
    }
    wallpaper ??= scenery()
    wallpaper.copy(frame.data)
    function round(x, y, w, h, c) {
      rect(x + 6, y, w - 12, h, c)
      rect(x + 3, y + 1, w - 6, h - 2, c)
      rect(x + 1, y + 3, w - 2, h - 6, c)
      rect(x, y + 6, w, h - 12, c)
    }
    round(60, 84, 360, 80, 0x142d36ff)
    round(60, 80, 360, 80, active ? 0xffbd51ff : 0x30c6aeff)
    round(64, 84, 352, 72, 0xfffef6ff)
    const count = Math.min([...value].length, 32)
    for (let i = 0; i < count; i++) rect(80 + i * 10, 116, 6, 8, 0x102238ff)
    if (caret && active) rect(80 + Math.min(cursor, 32) * 10, 110, 2, 20, 0x102238ff)
    return memoryFrame(frame, state())
  }
  return { input, capture, state }
}
