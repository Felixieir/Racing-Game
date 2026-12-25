// Printed matter of the race venue: more invented sponsors, team names, boards for braking
// distances, bends, gates and the drag strip. Faces for signSheet(names, extra).
import { words } from './signs.js'

const INK = [18, 20, 24]
const WHITE = [244, 243, 238]
const RED = [214, 32, 38]
const AMBER = [250, 176, 24]

/** Emblem of the venue: a sharp A over a kerb. */
const emblem = (r, x, y, h, c, bar = RED) => {
  const k = h / 100
  r.poly([[x, y + h], [x + 42 * k, y], [x + 62 * k, y], [x + 104 * k, y + h], [x + 82 * k, y + h], [x + 52 * k, y + 28 * k], [x + 22 * k, y + h]], c)
  r.poly([[x + 40 * k, y + 74 * k], [x + 66 * k, y + 74 * k], [x + 76 * k, y + h], [x + 30 * k, y + h]], bar)
}

export const SPONSORS = ['volta', 'krato', 'tessaro', 'helio', 'zendo', 'meridian', 'ferrox', 'nordlys', 'kestrel', 'arcus', 'oktara', 'lumora']
export const TEAMS = ['VANTA RACING', 'NORDWIND GP', 'HELIX WORKS', 'SOLANO', 'KOBOLD SPORT', 'ORYX TEAM', 'TUNDRA GP', 'MERIDIAN GP']
/** Main and second colour of each team, linear. */
export const LIVERY = [
  [[0.03, 0.032, 0.036], [0.55, 0.03, 0.02]],
  [[0.02, 0.09, 0.32], [0.62, 0.64, 0.66]],
  [[0.6, 0.6, 0.58], [0.02, 0.3, 0.28]],
  [[0.62, 0.2, 0.015], [0.03, 0.03, 0.035]],
  [[0.02, 0.2, 0.08], [0.6, 0.5, 0.08]],
  [[0.5, 0.012, 0.02], [0.62, 0.6, 0.56]],
  [[0.3, 0.45, 0.52], [0.03, 0.05, 0.1]],
  [[0.6, 0.42, 0.02], [0.03, 0.03, 0.035]]
]

export const FACES = {
  tessaro: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [92, 20, 34])
    r.ring(x + 48, y + 50, 26, 6, [240, 214, 170])
    r.shape(x + 18, y + 14, x + 80, y + 84, [240, 214, 170], (px, py) => Math.max(Math.abs(px - x - 48 - Math.sin((py - y) * 0.16) * 5) - 3, Math.abs(py - y - 34) - 20))
    words(r, x + 92, y + 65, w - 116, 40, [['TESSARO', [250, 236, 214], { weight: 0.5, tracking: 4 }], ['CAFFE', [240, 180, 90], { weight: 0.4, tracking: 3 }]])
  }],
  zendo: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [10, 12, 18])
    r.poly([[x + 24, y + 20], [x + 78, y + 20], [x + 78, y + 34], [x + 50, y + 62], [x + 78, y + 62], [x + 78, y + 76], [x + 24, y + 76], [x + 24, y + 62], [x + 52, y + 34], [x + 24, y + 34]], [0, 220, 190])
    words(r, x + 100, y + 66, w - 124, 44, [['ZENDO', WHITE, { weight: 0.7, tracking: 5 }], ['DATA', [0, 220, 190], { weight: 0.36, tracking: 4 }]])
  }],
  ferrox: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [200, 24, 28])
    r.disc(x + 48, y + 48, 32, WHITE)
    r.disc(x + 48, y + 48, 11, [200, 24, 28])
    for (let i = 0; i < 10; i++) r.disc(x + 48 + Math.cos(i * 0.628) * 21, y + 48 + Math.sin(i * 0.628) * 21, 3, [200, 24, 28])
    words(r, x + 98, y + 66, w - 122, 44, [['FERROX', WHITE, { weight: 0.76, tracking: 3, slant: 0.18 }], ['BRAKES', WHITE, { weight: 0.42, tracking: 2.4, slant: 0.18 }]])
  }],
  kestrel: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [232, 238, 244])
    r.poly([[x + 16, y + 70], [x + 62, y + 18], [x + 92, y + 22], [x + 58, y + 46], [x + 86, y + 50], [x + 46, y + 66]], [24, 82, 180])
    words(r, x + 108, y + 65, w - 130, 40, [['KESTREL', [24, 82, 180], { weight: 0.62, tracking: 3 }], ['AIR', [90, 100, 116], { weight: 0.4, tracking: 4 }]])
  }],
  oktara: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [0, 116, 74])
    r.poly([[x + 32, y + 16], [x + 64, y + 16], [x + 82, y + 34], [x + 82, y + 62], [x + 64, y + 80], [x + 32, y + 80], [x + 14, y + 62], [x + 14, y + 34]], [250, 224, 40])
    r.disc(x + 48, y + 48, 17, [0, 116, 74])
    words(r, x + 98, y + 66, w - 122, 44, [['OKTARA', WHITE, { weight: 0.66, tracking: 3 }], ['102', [250, 224, 40], { weight: 0.76, tracking: 2 }]])
  }],
  lumora: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [84, 38, 150])
    for (let i = 0; i < 8; i++) r.line([[x + 48 + Math.cos(i * 0.785) * 14, y + 48 + Math.sin(i * 0.785) * 14], [x + 48 + Math.cos(i * 0.785) * 32, y + 48 + Math.sin(i * 0.785) * 32]], 7, [255, 196, 90])
    words(r, x + 98, y + 65, w - 122, 40, [['LUMORA', WHITE, { weight: 0.52, tracking: 5 }], ['LED', [255, 196, 90], { weight: 0.52, tracking: 3 }]])
  }],
  arena: [1000, 96, (r, x, y, w) => {
    emblem(r, x + 14, y + 10, 74, WHITE)
    words(r, x + 116, y + 76, w - 130, 70, [['APEX', WHITE, { weight: 0.8, tracking: 4, slant: 0.18 }], ['MOTORSPORT RING', WHITE, { weight: 0.46, tracking: 4, slant: 0.18 }]])
  }],
  tyreText: [1000, 72, (r, x, y, w) => {
    words(r, x + 12, y + 60, w - 24, 54, [['KRATO', AMBER, { weight: 0.86, tracking: 4 }], ['TYRES', WHITE, { weight: 0.7, tracking: 4 }], ['KRATO', AMBER, { weight: 0.86, tracking: 4 }], ['TYRES', WHITE, { weight: 0.7, tracking: 4 }]], 0.9)
  }],
  portal: [640, 128, (r, x, y, w, h) => {
    r.rect(x, y, w, h, INK)
    emblem(r, x + 26, y + 20, 88, WHITE)
    words(r, x + 142, y + 92, w - 170, 74, [['APEX', WHITE, { weight: 0.8, tracking: 4, slant: 0.18 }], ['RING', RED, { weight: 0.62, tracking: 4, slant: 0.18 }]])
  }],
  finishing: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, WHITE)
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (const o of [0, w - 96]) if ((i + j) % 2) r.rect(x + o + i * 24, y + j * 24, 24, 24, INK)
    r.text('FINISH', x + w / 2, y + 68, 48, INK, { align: 0.5, weight: 0.8, tracking: 3, slant: 0.18, fit: w - 220 })
  }],
  control: [512, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, INK)
    words(r, x + 20, y + 46, w - 40, 32, [['RACE CONTROL', WHITE, { weight: 0.56, tracking: 4 }]])
  }],
  podium: [320, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, RED)
    words(r, x + 22, y + 47, w - 44, 34, [['PODIUM', WHITE, { weight: 0.74, tracking: 6, slant: 0.16 }]])
  }],
  fanzone: [320, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [0, 120, 170])
    words(r, x + 18, y + 47, w - 36, 34, [['FAN ZONE', WHITE, { weight: 0.7, tracking: 4 }]])
  }],
  grill: [256, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [250, 206, 60])
    words(r, x + 16, y + 47, w - 32, 34, [['GRILL', [150, 24, 18], { weight: 0.8, tracking: 4 }], ['BAR', INK, { weight: 0.6, tracking: 3 }]])
  }],
  gelato: [256, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [246, 176, 190])
    words(r, x + 16, y + 47, w - 32, 34, [['GELATO', [120, 30, 70], { weight: 0.7, tracking: 5 }]])
  }],
  shop: [256, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, INK)
    words(r, x + 16, y + 47, w - 32, 34, [['FAN', RED, { weight: 0.8, tracking: 4 }], ['SHOP', WHITE, { weight: 0.6, tracking: 4 }]])
  }],
  crest: [160, 160, (r, x, y) => {
    r.poly([[x + 12, y + 12], [x + 148, y + 12], [x + 148, y + 92], [x + 80, y + 150], [x + 12, y + 92]], WHITE)
    r.poly([[x + 20, y + 20], [x + 140, y + 20], [x + 140, y + 88], [x + 80, y + 140], [x + 20, y + 88]], [158, 14, 24])
    emblem(r, x + 36, y + 30, 80, WHITE, [250, 206, 60])
  }],
  lane1: [128, 128, (r, x, y) => plate(r, x, y, '1')],
  lane2: [128, 128, (r, x, y) => plate(r, x, y, '2')],
  staging: [256, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, INK)
    words(r, x + 14, y + 47, w - 28, 34, [['STAGE', AMBER, { weight: 0.76, tracking: 6 }]])
  }],
  sand: [256, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, AMBER)
    words(r, x + 14, y + 47, w - 28, 34, [['SAND TRAP', INK, { weight: 0.7, tracking: 3 }]])
  }]
}
for (const n of [50, 100, 150, 200]) {
  FACES['b' + n] = [96, 128, (r, x, y, w, h) => {
    r.rect(x, y, w, h, WHITE)
    for (let i = 0; i < 4 - Math.min(4, n / 50) + 1; i++) r.poly([[x, y + h - 10 - i * 22], [x + w, y + h - 32 - i * 22], [x + w, y + h - 20 - i * 22], [x, y + h + 2 - i * 22]], RED)
    r.rect(x, y, w, 56, WHITE)
    r.text(String(n), x + w / 2, y + 46, 34, INK, { align: 0.5, weight: 0.84, fit: w - 10 })
  }]
}
for (const [name, big, small] of [['ft60', '18', 'M'], ['eighth', '201', 'M  1/8'], ['half', '300', 'M'], ['quarter', '402', 'M  1/4'], ['braking', '?', '']]) {
  FACES[name] = [192, 128, (r, x, y, w, h) => {
    r.rect(x, y, w, h, INK)
    r.rect(x + 5, y + 5, w - 10, h - 10, [20, 92, 170])
    if (small) {
      r.text(big, x + w / 2, y + 66, 46, WHITE, { align: 0.5, weight: 0.8, fit: w - 30 })
      r.text(small, x + w / 2, y + 108, 24, AMBER, { align: 0.5, weight: 0.6, tracking: 2, fit: w - 40 })
    } else r.poly([[x + 96, y + 22], [x + 160, y + 108], [x + 32, y + 108]], AMBER)
  }]
}
for (let i = 1; i <= 16; i++) {
  FACES['t' + i] = [64, 64, (r, x, y) => {
    r.rect(x, y, 64, 64, RED)
    r.rect(x + 4, y + 4, 56, 56, WHITE)
    r.text(String(i), x + 32, y + 46, 34, INK, { align: 0.5, weight: 0.84, fit: 46 })
  }]
}
TEAMS.forEach((name, i) => {
  FACES['team' + i] = [256, 48, (r, x, y, w, h) => {
    const [a, b] = LIVERY[i].map(c => c.map(v => Math.round(Math.pow(v, 1 / 2.2) * 255)))
    r.rect(x, y, w, h, a)
    r.poly([[x, y], [x + 22, y], [x + 8, y + h], [x, y + h]], b)
    const dark = a[0] + a[1] + a[2] > 420
    words(r, x + 32, y + 35, w - 42, 25, [[name, dark ? INK : WHITE, { weight: 0.62, tracking: 2.4 }]])
  }]
})

function plate(r, x, y, t) {
  r.rect(x, y, 128, 128, WHITE)
  r.rect(x + 6, y + 6, 116, 116, INK)
  r.text(t, x + 64, y + 98, 80, WHITE, { align: 0.5, weight: 0.8 })
}
