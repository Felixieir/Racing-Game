// Minimal PNG writer so generated textures can be inspected without a browser.
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})
const crc = buf => {
  let c = 0xffffffff
  for (const b of buf) c = table[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'latin1')
  data.copy(out, 8)
  out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}
/** pixels: RGBA8, top row first. */
export function writePng(path, width, height, pixels) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) Buffer.from(pixels.buffer, pixels.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1)
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 6, 0, 0, 0], 8)
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}
/** Lays several equally sized RGBA tiles out in a row. */
export function sheet(tiles, size, cols = tiles.length) {
  const rows = Math.ceil(tiles.length / cols)
  const out = new Uint8Array(cols * size * rows * size * 4)
  tiles.forEach((t, n) => {
    const ox = (n % cols) * size
    const oy = Math.floor(n / cols) * size
    for (let y = 0; y < size; y++) out.set(t.subarray(y * size * 4, (y + 1) * size * 4), ((oy + y) * cols * size + ox) * 4)
  })
  return { width: cols * size, height: rows * size, data: out }
}
