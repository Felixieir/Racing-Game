// Sign faces of all worlds, drawn with the software canvas into one shared texture sheet.
// All brands are fictional and belong to the APEX universe.
import { Raster, textWidth } from '../core/font.js'

const RED = [214, 32, 38]
const INK = [18, 20, 24]
const WHITE = [244, 243, 238]
const BLUE = [22, 70, 160]
const GREEN = [18, 104, 66]
const AMBER = [250, 176, 24]

const mountain = (r, x, y, w, h, c) => r.poly([[x, y + h], [x + w * 0.34, y + h * 0.18], [x + w * 0.5, y + h * 0.52], [x + w * 0.66, y], [x + w, y + h]], c)

/**
 * Lettering of several styles in one line that always fits: parts [[text, colour, options]]
 * start at x and are scaled down together if they need more than `room` pixels.
 */
export function words(r, x, y, room, size, parts, gap = 0.55) {
  const width = ([text, , o = {}]) => textWidth(text, o.tracking ?? 1.5) + 0.12
  const lean = Math.max(0, ...parts.map(p => p[2]?.slant ?? 0))
  const total = parts.reduce((sum, p) => sum + width(p), gap * (parts.length - 1)) + lean
  const px = Math.min(size, room / total)
  for (const p of parts) {
    r.text(p[0], x, y, px, p[1], p[2])
    x += (width(p) + gap) * px
  }
}

/** name: [width, height, draw(raster, x, y, w, h)] in pixels. */
const FACES = {
  apex: [512, 128, (r, x, y, w, h) => {
    r.rect(x, y, w, h, INK)
    r.poly([[x + 28, y + 96], [x + 66, y + 28], [x + 86, y + 28], [x + 124, y + 96], [x + 104, y + 96], [x + 76, y + 48], [x + 48, y + 96]], RED)
    r.text('APEX', x + 144, y + 94, 60, WHITE, { weight: 0.62, slant: 0.18, tracking: 1.4 })
    r.text('RACING', x + 380, y + 94, 24, RED, { weight: 0.55, tracking: 1.6, slant: 0.18, fit: 112 })
  }],
  start: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, RED)
    r.text('START  FINISH', x + w / 2 - 4, y + 64, 36, WHITE, { align: 0.5, weight: 0.62, tracking: 2.2, slant: 0.15, fit: w - 60 })
  }],
  go: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, RED)
    r.text('START', x + w / 2 - 4, y + 66, 42, WHITE, { align: 0.5, weight: 0.62, tracking: 4, slant: 0.15 })
  }],
  finish: [512, 128, (r, x, y, w, h) => {
    r.rect(x, y, w, h, INK)
    for (const x0 of [x + 10, x + w - 74]) for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) r.rect(x0 + i * 16, y + 16 + j * 16, 16, 16, (i + j) % 2 ? INK : WHITE)
    r.text('FINISH', x + w / 2 - 4, y + 90, 62, WHITE, { align: 0.5, weight: 0.66, tracking: 3, slant: 0.15, fit: w - 190 })
  }],
  stripes: [256, 32, (r, x, y, w, h) => {
    r.rect(x, y, w, h, WHITE)
    for (let i = -1; i < 5; i++) r.poly([[Math.max(x, x + i * 56 + 32), y + h], [Math.max(x, x + i * 56 + 60), y + h], [Math.min(x + w, x + i * 56 + 92), y], [Math.min(x + w, x + i * 56 + 64), y]], RED)
  }],
  checker: [256, 64, (r, x, y, w, h) => {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) r.rect(x + i * 16, y + j * 16, 16, 16, (i + j) % 2 ? INK : WHITE)
  }],
  // sponsors
  volta: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [250, 206, 22])
    r.poly([[x + 54, y + 12], [x + 28, y + 52], [x + 46, y + 52], [x + 36, y + 84], [x + 70, y + 40], [x + 50, y + 40], [x + 64, y + 12]], INK)
    words(r, x + 92, y + 66, w - 116, 38, [['VOLTA ENERGY', INK, { weight: 0.6, tracking: 2 }]])
  }],
  meridian: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [16, 44, 92])
    r.ring(x + 50, y + 48, 30, 5, WHITE)
    r.line([[x + 50, y + 18], [x + 50, y + 78]], 4, WHITE)
    r.line([[x + 22, y + 48], [x + 78, y + 48]], 4, WHITE)
    words(r, x + 102, y + 65, w - 126, 38, [['MERIDIAN', WHITE, { weight: 0.52, tracking: 2.4 }], ['TIME', [120, 180, 240], { weight: 0.42, tracking: 2.4 }]])
  }],
  krato: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, WHITE)
    r.rect(x, y + h - 14, w, 14, [220, 60, 20])
    words(r, x + 26, y + 66, w - 52, 46, [['KRATO', [220, 60, 20], { weight: 0.75, tracking: 2, slant: 0.2 }], ['TYRES', INK, { weight: 0.6, tracking: 2, slant: 0.2 }]])
  }],
  nordlys: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [10, 88, 84])
    for (let i = 0; i < 4; i++) r.line([[x + 20 + i * 14, y + 80], [x + 34 + i * 14, y + 16]], 6, [90 + i * 40, 240, 200])
    words(r, x + 100, y + 64, w - 124, 34, [['NORDLYS AUDIO', WHITE, { weight: 0.5, tracking: 2.4 }]])
  }],
  helio: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [238, 92, 24])
    r.disc(x + 50, y + 48, 24, WHITE)
    r.disc(x + 58, y + 44, 20, [238, 92, 24])
    words(r, x + 96, y + 68, w - 120, 42, [['HELIO OIL', WHITE, { weight: 0.66, tracking: 2 }]])
  }],
  arcus: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [24, 24, 28])
    r.shape(x, y, x + 96, y + h, [90, 200, 255], (px, py) => Math.max(Math.abs(Math.hypot(px - x - 50, py - y - 74) - 38) - 6, py - y - 74))
    words(r, x + 108, y + 65, w - 132, 42, [['ARCUS', WHITE, { weight: 0.5, tracking: 4 }], ['OPTICS', [90, 200, 255], { weight: 0.36, tracking: 3 }]])
  }],
  // road signs
  bendLeft: [96, 96, (r, x, y) => chevron(r, x, y, -1)],
  bendRight: [96, 96, (r, x, y) => chevron(r, x, y, 1)],
  serpentine: [128, 128, (r, x, y) => {
    triangle(r, x, y)
    r.line([[x + 54, y + 96], [x + 54, y + 82], [x + 74, y + 72], [x + 54, y + 60], [x + 64, y + 48]], 8, INK)
  }],
  rocks: [128, 128, (r, x, y) => {
    triangle(r, x, y)
    r.poly([[x + 44, y + 98], [x + 44, y + 50], [x + 58, y + 62], [x + 62, y + 78], [x + 72, y + 98]], INK)
    r.disc(x + 74, y + 72, 5, INK)
    r.disc(x + 82, y + 88, 6, INK)
  }],
  elk: [128, 128, (r, x, y) => {
    triangle(r, x, y)
    r.poly([[x + 44, y + 70], [x + 74, y + 66], [x + 80, y + 76], [x + 76, y + 98], [x + 71, y + 98], [x + 70, y + 84], [x + 54, y + 84], [x + 52, y + 98], [x + 47, y + 98]], INK)
    r.line([[x + 48, y + 70], [x + 42, y + 58], [x + 34, y + 60]], 6, INK)
    r.line([[x + 43, y + 58], [x + 40, y + 48], [x + 47, y + 44]], 3, INK)
  }],
  limit80: [96, 96, (r, x, y) => limit(r, x, y, '80')],
  limit50: [96, 96, (r, x, y) => limit(r, x, y, '50')],
  noPassing: [96, 96, (r, x, y) => {
    r.disc(x + 48, y + 48, 46, RED)
    r.disc(x + 48, y + 48, 35, WHITE)
    r.rect(x + 22, y + 44, 22, 14, RED, 5)
    r.rect(x + 52, y + 44, 22, 14, INK, 5)
  }],
  escape: [128, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [8, 122, 62])
    r.disc(x + 43, y + 13, 5.5, WHITE)
    r.line([[x + 41, y + 23], [x + 36, y + 37]], 8, WHITE)
    r.line([[x + 38, y + 38], [x + 47, y + 44], [x + 43, y + 57]], 5, WHITE)
    r.line([[x + 36, y + 38], [x + 29, y + 46], [x + 17, y + 47]], 5, WHITE)
    r.line([[x + 43, y + 23], [x + 52, y + 29], [x + 60, y + 24]], 4, WHITE)
    r.line([[x + 40, y + 23], [x + 29, y + 25], [x + 25, y + 33]], 4, WHITE)
    r.poly([[x + 74, y + 27], [x + 96, y + 27], [x + 96, y + 15], [x + 118, y + 32], [x + 96, y + 49], [x + 96, y + 37], [x + 74, y + 37]], WHITE)
  }],
  tunnel: [128, 128, (r, x, y) => {
    r.rect(x + 2, y + 2, 124, 124, WHITE, 10)
    r.rect(x + 6, y + 6, 116, 116, BLUE, 8)
    r.shape(x + 20, y + 20, x + 108, y + 100, WHITE, (px, py) => {
      const d = Math.hypot(px - x - 64, Math.min(0, py - y - 66)) - 38
      return Math.max(d, py - y - 100)
    })
    r.poly([[x + 38, y + 100], [x + 58, y + 58], [x + 70, y + 58], [x + 90, y + 100]], INK)
  }],
  pass: [384, 192, (r, x, y, w, h) => {
    r.rect(x, y, w, h, WHITE, 12)
    r.rect(x + 5, y + 5, w - 10, h - 10, GREEN, 9)
    mountain(r, x + 22, y + 34, 96, 62, WHITE)
    r.text('APEX PASS', x + 136, y + 92, 38, WHITE, { weight: 0.5, fit: 226 })
    r.text('2 160 M', x + 136, y + 150, 34, AMBER, { weight: 0.5 })
  }],
  villages: [384, 192, (r, x, y, w, h) => {
    r.rect(x, y, w, h, WHITE, 12)
    r.rect(x + 5, y + 5, w - 10, h - 10, BLUE, 9)
    ;[['VALDORA', '12'], ['MONTE LUCE', '27'], ['SANT ELVA', '41']].forEach(([a, b], i) => {
      r.text(a, x + 26, y + 58 + i * 50, 27, WHITE, { weight: 0.44, fit: 250 })
      r.text(b, x + w - 26, y + 58 + i * 50, 27, WHITE, { weight: 0.44, align: 1 })
    })
  }],
  scenic: [128, 128, (r, x, y) => {
    r.rect(x + 2, y + 2, 124, 124, WHITE, 10)
    r.rect(x + 6, y + 6, 116, 116, [112, 66, 34], 8)
    mountain(r, x + 20, y + 32, 88, 56, WHITE)
    r.rect(x + 20, y + 94, 88, 6, WHITE)
  }],
  km: [64, 64, (r, x, y) => {
    r.rect(x, y, 64, 64, WHITE)
    r.rect(x, y, 64, 18, RED)
    r.text('KM', x + 32, y + 42, 16, INK, { align: 0.5 })
  }]
}
for (let i = 1; i <= 4; i++) {
  FACES['km' + i] = [64, 96, (r, x, y) => {
    r.rect(x, y, 64, 96, WHITE)
    r.rect(x, y, 64, 26, RED)
    r.text('KM', x + 32, y + 48, 13, INK, { align: 0.5 })
    r.text(String(i), x + 32, y + 86, 28, INK, { align: 0.5, weight: 0.6 })
  }]
}
for (const m of [50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
  FACES['m' + m] = [192, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, INK, 6)
    r.rect(x + 4, y + 4, w - 8, h - 8, AMBER, 5)
    r.text(String(m), x + w / 2 - 14, y + 70, 46, INK, { align: 0.5, weight: 0.62 })
    r.text('M', x + w - 14, y + 70, 22, INK, { align: 1, weight: 0.55 })
  }]
}

function chevron(r, x, y, d) {
  r.rect(x, y, 96, 96, WHITE, 6)
  r.rect(x + 3, y + 3, 90, 90, RED, 5)
  const c = x + 48
  r.poly([[c - d * 24, y + 10], [c + d * 2, y + 10], [c + d * 30, y + 48], [c + d * 2, y + 86], [c - d * 24, y + 86], [c + d * 4, y + 48]], WHITE)
}
function triangle(r, x, y) {
  r.poly([[x + 64, y + 6], [x + 124, y + 116], [x + 4, y + 116]], RED)
  r.poly([[x + 64, y + 28], [x + 106, y + 106], [x + 22, y + 106]], WHITE)
}
function limit(r, x, y, t) {
  r.disc(x + 48, y + 48, 46, RED)
  r.disc(x + 48, y + 48, 35, WHITE)
  r.text(t, x + 48, y + 64, 32, INK, { align: 0.5, weight: 0.62 })
}

const sheets = new Map()
/**
 * Packs the named faces (plus extra ones given as { name: [w, h, draw] }) into one sheet.
 * Returns the raster and uv(name) -> [u0, v0, u1, v1].
 */
export function signSheet(names, extra = {}, size = 1024) {
  const key = names.join() + '|' + Object.keys(extra).join() + size
  if (sheets.has(key)) return sheets.get(key)
  const all = { ...FACES, ...extra }
  const list = [...names, ...Object.keys(extra)].map(name => ({ name, face: all[name] })).filter(e => e.face)
  list.sort((a, b) => b.face[1] - a.face[1] || b.face[0] - a.face[0])
  const pad = 4
  let x = pad
  let y = pad
  let row = 0
  const spots = new Map()
  for (const { name, face } of list) {
    const [w, h] = face
    if (x + w + pad > size) {
      x = pad
      y += row + pad * 2
      row = 0
    }
    spots.set(name, [x, y, w, h])
    x += w + pad * 2
    row = Math.max(row, h)
  }
  const height = 2 ** Math.ceil(Math.log2(y + row + pad))
  const raster = new Raster(size, height, [0, 0, 0, 0])
  for (const { name, face } of list) face[2](raster, ...spots.get(name))
  const sheet = {
    raster,
    has: name => spots.has(name),
    size: name => all[name] && [all[name][0], all[name][1]],
    uv(name) {
      const [px, py, w, h] = spots.get(name)
      return [px / size, 1 - (py + h) / height, (px + w) / size, 1 - py / height]
    }
  }
  sheets.set(key, sheet)
  return sheet
}
export { INK, WHITE, RED, BLUE, GREEN, AMBER }
