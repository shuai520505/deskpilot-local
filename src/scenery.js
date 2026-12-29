// A small pixel landscape drawn once for the in-memory desktop. No host fonts
// or external images are needed to reproduce a frame.
export function scenery() {
  const width = 480,
    height = 240
  const data = Buffer.alloc(width * height * 4)
  const point = (x, y, c) => {
    if (x >= 0 && x < width && y >= 0 && y < height) data.writeUInt32BE(c, 4 * (x + y * width))
  }
  const mix = (a, b, t) => {
    const channel = (shift) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t)
    return ((channel(16) << 24) | (channel(8) << 16) | (channel(0) << 8) | 255) >>> 0
  }
  let seed = 739
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let y = 0; y < height; y++) {
    const color =
      y < 115
        ? mix(0xf38d6b, 0xffe2a3, y / 115)
        : mix(0x96d4ba, 0x327e80, Math.max(0, (y - 168) / 72))
    for (let x = 0; x < width; x++) point(x, y, color)
  }
  for (let y = 0; y < 90; y++)
    for (let x = 300; x < 400; x++) {
      if ((x - 348) ** 2 + (y - 54) ** 2 <= 27 ** 2) point(x, y, 0xfff1b7ff)
    }
  for (let c = 0; c < 21; c++) {
    const x = Math.floor(random() * 480),
      y = 10 + Math.floor(random() * 63)
    const len = 12 + Math.floor(random() * 50)
    for (let i = 0; i < len; i++) {
      const h = Math.floor(2 + 2 * Math.sin(i / 5) + Math.sin(i / 2))
      for (let j = 0; j < h; j++) point(x + i, y - j, 0xffcc91ff)
    }
  }
  function slope(knots, color, jitter) {
    let i = 1
    for (let x = 0; x < width; x++) {
      if (x > knots[i][0]) i++
      const [a, h] = knots[i - 1],
        [b, k] = knots[i]
      const top = Math.floor(
        h + ((k - h) * (x - a)) / (b - a) + Math.sin(x / 4) * jitter + random() * jitter,
      )
      for (let y = top; y < 171; y++) point(x, y, color)
    }
  }
  slope(
    [
      [0, 64],
      [32, 47],
      [59, 68],
      [125, 35],
      [155, 49],
      [176, 45],
      [251, 77],
      [291, 59],
      [341, 76],
      [380, 58],
      [416, 67],
      [480, 41],
    ],
    0xd47c68ff,
    1.5,
  )
  slope(
    [
      [0, 75],
      [35, 50],
      [58, 56],
      [74, 45],
      [108, 68],
      [135, 59],
      [196, 95],
      [239, 75],
      [281, 98],
      [384, 66],
      [415, 76],
      [462, 45],
      [480, 55],
    ],
    0x936269ff,
    1.9,
  )
  slope(
    [
      [0, 45],
      [28, 63],
      [53, 67],
      [103, 93],
      [190, 85],
      [274, 126],
      [343, 100],
      [410, 85],
      [480, 54],
    ],
    0x455464ff,
    1.2,
  )
  slope(
    [
      [0, 62],
      [50, 91],
      [133, 110],
      [220, 125],
      [360, 129],
      [410, 113],
      [480, 70],
    ],
    0x286065ff,
    2,
  )
  for (let i = 0; i < 920; i++) {
    const y = 171 + Math.floor(random() * 69),
      x = Math.floor(random() * 480)
    const light = Math.abs(x - 336) < random() * (y - 142)
    const len = 1 + Math.floor(random() * 14)
    for (let j = 0; j < len; j++)
      point(x + j, y, light ? 0xffdb94ff : i % 2 ? 0x77b9aaff : 0x459397ff)
  }
  function pine(x, base, h, color) {
    for (let j = 0; j < h; j++) {
      const spread = Math.floor((j % Math.max(4, Math.round(h / 6))) * 0.5 + j * 0.1)
      for (let k = -spread; k <= spread; k++) {
        if (j < h * 0.9 || Math.abs(k) < 2)
          point(x + k, base - h + j + Math.floor(Math.abs(k) * 0.45), color)
      }
    }
  }
  for (const [span, side, level, c] of [
    [196, 1, 187, 0x1e545bff],
    [88, -1, 196, 0x1e545bff],
    [122, 1, 230, 0x102f3bff],
    [64, -1, 232, 0x102f3bff],
  ]) {
    for (let i = 0; i < span; i++) {
      const x = side === 1 ? i : 479 - i
      const base = level - Math.floor((span - i) * 0.12 + Math.sin(i / 9) * 1.4)
      for (let y = base; y < (level === 187 || level === 196 ? level : 240); y++) point(x, y, c)
      if (i % 4 === 0)
        pine(x, base + 2, Math.floor(4 + ((span - i) / span) ** 2 * (12 + random() * 82)), c)
    }
  }
  for (const [x, y] of [
    [211, 39],
    [224, 32],
    [237, 37],
    [203, 44],
  ]) {
    for (let i = -4; i <= 4; i++) point(x + i, y + Math.round(2 - Math.abs(i) * 0.5), 0x52475aff)
  }
  return data
}
