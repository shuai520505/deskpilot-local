import png from 'pngjs'
import { checkSize } from './frames.js'

function decode(data, width, height) {
  if (typeof data !== 'string' || data.length > 96 * 1024 * 1024)
    throw Error('Invalid frame payload')
  const bytes = Buffer.from(data, 'base64')
  if (
    bytes.length < 33 ||
    bytes.readUInt32BE(16) !== width ||
    bytes.readUInt32BE(20) !== height ||
    bytes[24] !== 8 ||
    bytes[28] !== 0
  )
    throw Error('Invalid frame dimensions or format')
  return png.PNG.sync.read(bytes)
}

// The decoder owns a single mutable RGBA canvas. Call png() when a durable
// snapshot is needed. A full frame always resynchronizes a dropped stream.
export class FrameDecoder {
  #image
  #seq
  get seq() {
    return this.#seq
  }
  push(frame) {
    const { width, height, kind, seq, data, base, rect } = frame
    checkSize(frame)
    if (!Number.isSafeInteger(seq) || seq < 0) throw Error('Invalid frame sequence')
    if (kind === 'full') this.#image = decode(data, width, height)
    else {
      if (
        !this.#image ||
        base !== this.#seq ||
        seq !== base + 1 ||
        width !== this.#image.width ||
        height !== this.#image.height
      )
        throw Error('Missing base frame')
      if (kind === 'patch') {
        checkSize(rect)
        const { x, y, width: w, height: h } = rect
        if (
          !Number.isInteger(x) ||
          !Number.isInteger(y) ||
          x < 0 ||
          y < 0 ||
          x + w > width ||
          y + h > height
        )
          throw Error('Invalid patch rectangle')
        const patch = decode(data, w, h)
        png.PNG.bitblt(patch, this.#image, 0, 0, w, h, x, y)
      } else if (kind !== 'same') throw Error('Unknown frame kind')
    }
    this.#seq = seq
    return this.#image
  }
  png() {
    if (!this.#image) throw Error('No frame received')
    return png.PNG.sync.write(this.#image)
  }
}
