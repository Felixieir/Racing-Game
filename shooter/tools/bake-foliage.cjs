// Zeichnet einen Atlas aus Nadelästen (Farbe, Normale, Alpha) mit Canvas2D im Headless-Browser.
// 2 Spalten x 4 Zeilen: 0-3 Tanne, 4-5 Kiefer, 6 Totholz, 7 vertrockneter Ast. Stamm-Ansatz jeweils links.
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const OUT = path.join(__dirname, 'cache')
;(async () => {
  const b = await chromium.launch(), p = await b.newPage()
  const res = await p.evaluate(() => {
    const W = 2048, CW = 2048, CH = 1024, SZ = 4096 // Zellen bei 2x-Supersampling
    function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
    function draw(mode) {
      const c = document.createElement('canvas'); c.width = c.height = SZ
      const g = c.getContext('2d'); g.lineCap = 'round'
      const enc = (nx, ny) => { const l = Math.hypot(nx, ny, 1); return `rgb(${(nx / l * .5 + .5) * 255 | 0},${(ny / l * .5 + .5) * 255 | 0},${(1 / l * .5 + .5) * 255 | 0})` }
      const line = (x0, y0, x1, y1, w, col, tilt) => {
        const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1
        g.strokeStyle = mode === 'color' ? col : enc(-dy / l * tilt, -dx / l * tilt)
        g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke()
      }
      const bark = (r, d) => { const v = 38 + r() * 26 - d * 12; return `rgb(${v * 1.18 | 0},${v * .95 | 0},${v * .72 | 0})` }
      // Zweig als Polylinie mit Nadeln
      function twig(r, x, y, a, len, w, o, depth) {
        const n = Math.max(5, len / 14 | 0); let px = x, py = y, ang = a; const pts = [[x, y, a]]
        for (let i = 0; i < n; i++) { ang += (r() - .5) * o.wob + o.droop * Math.sin(ang) * -.004; const nx = px + Math.cos(ang) * len / n, ny = py + Math.sin(ang) * len / n; pts.push([nx, ny, ang]); px = nx; py = ny }
        for (let pass = 0; pass < 2; pass++) {
          if (pass === 1) for (let i = 0; i < n; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; line(ax, ay, bx, by, Math.max(1.6, w * (1 - i / n * .75)), bark(r, 0), .35) }
          if (!o.needle) continue
          const N = len * o.density
          for (let k = 0; k < N; k++) {
            const t = k / N, i = Math.min(n - 1, t * n | 0), f = t * n - i
            const [ax, ay, aa] = pts[i], [bx, by] = pts[i + 1]
            const sx = ax + (bx - ax) * f, sy = ay + (by - ay) * f
            if (t < o.bare && r() > .25) continue
            const side = r() < .5 ? -1 : 1, top = pass === 1
            const spread = (top ? .35 : .75) + r() * .55
            const na = aa + side * spread * o.spread * (1 - t * .35)
            const nl = o.needle * (.65 + r() * .5) * (1 - Math.max(0, t - .85) * 1.6)
            const tip = Math.pow(t, 3) * o.tip
            const lum = (top ? 1 : .55) * (.72 + r() * .55) + tip
            const [cr, cg, cb] = o.col
            const y = r() * .22
            const col = `rgb(${Math.min(255, (cr + y * 60) * lum) | 0},${Math.min(255, (cg + y * 28) * lum) | 0},${Math.min(255, cb * lum) | 0})`
            line(sx, sy, sx + Math.cos(na) * nl, sy + Math.sin(na) * nl, o.nw * (.8 + r() * .5), col, (r() - .3) * 1.1)
          }
        }
        return pts
      }
      // Kompletter Ast: Hauptachse mit wechselständigen Seitenzweigen und Zweigen zweiter Ordnung
      function spray(r, ox, oy, o) {
        const L = CW * .93, x0 = ox + 14, y0 = oy + CH / 2
        const main = []; let ang = 0, px = x0, py = y0; const n = 46
        for (let i = 0; i <= n; i++) { main.push([px, py, ang]); ang += (r() - .5) * .055 - (py - y0) * .00022; px += Math.cos(ang) * L / n; py += Math.sin(ang) * L / n }
        const jobs = []
        for (let i = 2; i < n; i++) {
          const t = i / n
          for (const s of [-1, 1]) {
            if (r() < o.gap) continue
            const env = Math.pow(Math.sin(Math.min(1, t * 1.9 + .12) * Math.PI / 2), .7) * Math.pow(1 - t, .62)
            const len = CH * .60 * env * (.72 + r() * .42) + 40
            const a = main[i][2] + s * (o.angle + (r() - .5) * .3) * (1 - t * .35)
            jobs.push([main[i][0], main[i][1], a, len, s, t])
          }
        }
        jobs.sort(() => r() - .5)
        for (const [x, y, a, len, s] of jobs) {
          const sub = Math.max(0, len / 62 | 0)
          const base = twig(r, x, y, a, len, 5, { ...o, needle: 0 }, 1)
          for (let j = 1; j < sub; j++) {
            const q = base[Math.min(base.length - 1, j / sub * base.length | 0)]
            for (const ss of [-1, 1]) if (r() > o.gap + .12) twig(r, q[0], q[1], q[2] + ss * (.62 + r() * .3), len * .34 * (1 - j / sub * .55) * (.7 + r() * .6), 3, o, 2)
          }
          twig(r, x, y, a, len, 6, o, 1)
        }
        for (let i = 0; i < n; i++) line(main[i][0], main[i][1], main[i + 1][0], main[i + 1][1], Math.max(4, 17 * (1 - i / n)), bark(r, 0), .3)
        const e = main[(n * .5) | 0]; twig(r, e[0], e[1], e[2], L * .47, 6, o, 0)
      }
      // Kiefer: kahlere Achse, lange Nadeln in Büscheln an den Triebenden
      function pine(r, ox, oy) {
        const x0 = ox + 14, y0 = oy + CH / 2, L = CW * .7
        const burst = (x, y, a, s) => {
          for (let ring = 0; ring < 5; ring++) for (let k = 0; k < 34; k++) {
            const back = r() * 190 * s, bx = x - Math.cos(a) * back, by = y - Math.sin(a) * back
            const na = a + (r() - .5) * 2 * (.3 + back / 190 * .95), nl = (120 + r() * 95) * s
            const lum = (.42 + ring * .14) * (.75 + r() * .5), yv = r()
            line(bx, by, bx + Math.cos(na) * nl, by + Math.sin(na) * nl, 3.5, `rgb(${(62 + yv * 26) * lum * 1.25 | 0},${(84 + yv * 12) * lum * 1.25 | 0},${52 * lum * 1.25 | 0})`, (r() - .4) * 1.2)
          }
        }
        const ends = []
        const grow = (x, y, a, len, w, d) => {
          const n = 14; let px = x, py = y, ang = a
          for (let i = 0; i < n; i++) {
            ang += (r() - .5) * .16; const nx = px + Math.cos(ang) * len / n, ny = py + Math.sin(ang) * len / n
            line(px, py, nx, ny, Math.max(5, w * (1 - i / n * .6)), bark(r, 0), .4); px = nx; py = ny
            if (d < 2 && i > (d ? 3 : 1) && i % (d ? 3 : 1) === 0) grow(px, py, ang + ((i + d) % 2 ? -1 : 1) * (.5 + r() * .45), len * (d ? .34 : .3) * (.75 + r() * .5) * (1 - i / n * .3), w * .5, d + 1)
            if (d === 0 && i > 9 || d === 1 && i > 10) ends.push([px, py, ang, 2])
          }
          ends.push([px, py, ang, d])
        }
        grow(x0, y0, 0, L, 20, 0)
        for (const [x, y, a, d] of ends) { const m = 60; if (y > oy + m && y < oy + CH - m && x < ox + CW - m) burst(x, y, a, d === 2 ? .62 : .8) }
      }
      function dead(r, ox, oy, needles) {
        const grow = (x, y, a, len, w, d) => {
          const n = 14; let px = x, py = y, ang = a
          for (let i = 0; i < n; i++) {
            ang += (r() - .5) * .28; const nx = px + Math.cos(ang) * len / n, ny = py + Math.sin(ang) * len / n
            const v = 58 + r() * 34; line(px, py, nx, ny, Math.max(2.4, w * (1 - i / n * .7)), `rgb(${v * 1.05 | 0},${v * .95 | 0},${v * .8 | 0})`, .5)
            if (needles && d > 0) for (let k = 0; k < 5; k++) { const na = ang + (r() < .5 ? -1 : 1) * (.4 + r() * .7), l = 22 + r() * 16, q = .6 + r() * .6; line(px, py, px + Math.cos(na) * l, py + Math.sin(na) * l, 2.6, `rgb(${98 * q | 0},${70 * q | 0},${42 * q | 0})`, .6) }
            px = nx; py = ny
            if (d < 3 && i > 0 && r() < .72) grow(px, py, ang + (r() < .5 ? -1 : 1) * (.5 + r() * .5), len * (d ? .3 + r() * .22 : .2 + r() * .13) * (1 - i / n * .5), w * .5, d + 1)
          }
        }
        grow(ox + 14, oy + CH / 2, 0, CW * .8, 17, 0)
      }
      const fir = { needle: 27, nw: 3, density: 1.05, spread: 1.0, wob: .08, droop: 0, bare: .08, tip: .3, gap: .36, angle: .84, col: [47, 68, 39] }
      const cells = [
        r => spray(r, 0, 0, fir), r => spray(r, CW, 0, { ...fir, gap: .46, angle: .72, col: [44, 63, 40] }),
        r => spray(r, 0, CH, { ...fir, gap: .28, angle: .95, col: [52, 70, 38] }), r => spray(r, CW, CH, { ...fir, gap: .5, density: .95, col: [60, 70, 38] }),
        r => pine(r, 0, CH * 2), r => pine(r, CW, CH * 2),
        r => dead(r, 0, CH * 3, false), r => dead(r, CW, CH * 3, true)
      ]
      cells.forEach((f, i) => { const x = (i % 2) * CW, y = (i / 2 | 0) * CH; g.save(); g.beginPath(); g.rect(x + 6, y + 6, CW - 12, CH - 12); g.clip(); f(rng(1000 + i * 77)); g.restore() })
      const o = document.createElement('canvas'); o.width = o.height = W; const q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, W, W)
      return o.toDataURL('image/png')
    }
    return [draw('color'), draw('normal')]
  })
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(OUT + '/foliage-color.png', Buffer.from(res[0].split(',')[1], 'base64'))
  fs.writeFileSync(OUT + '/foliage-normal.png', Buffer.from(res[1].split(',')[1], 'base64'))
  await b.close()
})()
