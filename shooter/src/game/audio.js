import { clamp, pick, rand } from '../world/util.js'
// Sämtliche Klänge werden im Browser erzeugt; keine Audiodateien.
export class Sound {
  constructor() { this.vol = .8; this.ctx = null; this.lx = this.ly = this.lz = 0; this.yaw = 0 }
  init() {
    if (this.ctx) { this.ctx.resume(); return }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return
    const c = this.ctx = new A(), R = this.R = c.sampleRate
    this.master = c.createGain(); this.master.gain.value = this.vol; this.duck = c.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 20000
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .16
    this.duck.connect(comp); comp.connect(this.master); this.master.connect(c.destination); this.out = this.duck
    // Hallantwort eines Waldtals: diffuse Reflexionen an Stämmen plus zwei Hang-Echos
    const ir = c.createBuffer(2, R * 2.6, R); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / R, e = Math.exp(-t * 3.1) * .55 + (t > .31 ? Math.exp(-(t - .31) * 6) * .5 : 0) + (t > .74 ? Math.exp(-(t - .74) * 5) * .26 : 0); l += ((Math.random() * 2 - 1) - l) * clamp(.65 - t * .42, .07, 1); d[i] = l * e * (Math.random() < .5 + t ? 1 : .25) } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .5; this.rev.connect(rg); rg.connect(this.out)
    const mk = (len, f) => { const b = c.createBuffer(1, R * len | 0, R), d = b.getChannelData(0); f(d, R); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < d.length; i++) d[i] /= m; return b }, N = () => Math.random() * 2 - 1
    this.b = {
      shot: [0, 1, 2].map(() => mk(.5, d => { let a = 0, b = 0, ph = 0; const f0 = rand(125, 150); for (let i = 0; i < d.length; i++) { const t = i / R, n = N(); a += (n - a) * .34; b += (n - b) * .06; ph += 6.283 * (42 + f0 * Math.exp(-t * 32)) / R; d[i] = Math.tanh((n * Math.exp(-t * 150) * 1.5 + a * Math.exp(-t * 34) * 1.7 + b * Math.exp(-t * 13) * 3 + Math.sin(ph) * Math.exp(-t * 17) * 1.25) * 1.7) } })),
      far: [0, 1].map(() => mk(.7, d => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / R, n = N(); a += (n - a) * .16; b += (n - b) * .03; d[i] = a * Math.exp(-t * 26) * 1.6 + b * Math.exp(-t * 8) * 2.6 } })),
      boom: [mk(2.6, d => { let a = 0, b = 0, ph = 0; for (let i = 0; i < d.length; i++) { const t = i / R, n = N(); a += (n - a) * (.3 * Math.exp(-t * 5) + .012); b += (n - b) * .012; ph += 6.283 * (24 + 62 * Math.exp(-t * 9)) / R; d[i] = Math.tanh((n * Math.exp(-t * 60) + a * Math.exp(-t * 4.4) * 2.4 + b * Math.exp(-t * 1.7) * 5 + Math.sin(ph) * Math.exp(-t * 3.2) * 1.4) * 1.8) } })],
      step: [0, 1, 2, 3, 4, 5].map(() => mk(.26, d => { const gr = Array.from({ length: 15 }, () => [rand(.005, .17), rand(.002, .009), rand(.2, 1)]); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / R, n = N(); let e = 0; for (const [o, l, g] of gr) if (t > o) e += Math.exp(-(t - o) / l) * g; a += (n - a) * .5; b += (n - b) * .04; d[i] = (n - a * .6) * e * .5 + b * Math.exp(-t * 34) * 4.5 } })),
      stone: [mk(.16, d => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / R; a += (N() - a) * .3; d[i] = a * Math.exp(-t * 48) + N() * Math.exp(-t * 160) * .5 } })],
      noise: [mk(3, d => { for (let i = 0; i < d.length; i++) d[i] = N() })],
      pink: [mk(7, d => { let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < d.length; i++) { const w = N(); b0 = .997 * b0 + w * .03; b1 = .963 * b1 + w * .08; b2 = .57 * b2 + w * .3; d[i] = b0 + b1 + b2 + w * .1 } const F = R * .5 | 0; for (let i = 0; i < F; i++) { const k = i / F; d[i] = d[i] * k + d[d.length - F + i] * (1 - k) } })]
    }
    this.ambient()
  }
  setVol(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .05) }
  listener(p, yaw) { this.lx = p.x; this.ly = p.y; this.lz = p.z; this.yaw = yaw }
  // Quelle -> Filter -> Lautstärke -> Stereo; pos = Weltposition
  play(buf, { g = 1, r = 1, lp = 0, hp = 0, pos, rev = .15, ref = 8, dur, at = 0, off = 0 } = {}) {
    const c = this.ctx; if (!c || c.state !== 'running') return; let vol = g, pan = 0, cut = lp || 20000
    if (pos) { const dx = pos.x - this.lx, dy = pos.y - this.ly, dz = pos.z - this.lz, d = Math.hypot(dx, dy, dz); vol *= ref / (ref + Math.max(0, d - 1)); cut = Math.min(cut, 20000 / (1 + d * .055)); const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); pan = clamp((dx * rx + dz * rz) / Math.max(1.5, d), -1, 1) * .85; rev *= 1 + d * .022; at += Math.min(.2, d / 343) }
    if (vol < .004) return; const s = c.createBufferSource(); s.buffer = Array.isArray(buf) ? pick(buf) : buf; s.playbackRate.value = r; let n = s, t = c.currentTime + at
    if (cut < 19000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; n.connect(f); n = f } if (hp) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; n.connect(f); n = f }
    const G = c.createGain(); G.gain.value = vol; n.connect(G); let e = G; if (c.createStereoPanner && pan) { const p = c.createStereoPanner(); p.pan.value = pan; G.connect(p); e = p } e.connect(this.out); if (rev > .01) { const w = c.createGain(); w.gain.value = Math.min(1.2, rev); e.connect(w); w.connect(this.rev) }
    s.start(t, off); if (dur) { G.gain.setValueAtTime(vol, t); G.gain.exponentialRampToValueAtTime(.0008, t + dur); s.stop(t + dur + .02) } return s
  }
  tone(f0, f1, dur, g = .2, type = 'sine', { pos, at = 0, rev = 0 } = {}) { const c = this.ctx; if (!c || c.state !== 'running') return; let v = g; if (pos) v *= 6 / (6 + Math.hypot(pos.x - this.lx, pos.z - this.lz)); const o = c.createOscillator(), G = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); G.gain.setValueAtTime(0, t); G.gain.linearRampToValueAtTime(v, t + .004); G.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(G); G.connect(this.out); if (rev) { const w = c.createGain(); w.gain.value = rev; G.connect(w); w.connect(this.rev) } o.start(t); o.stop(t + dur + .02) }
  shot() { if (!this.ctx) return; this.play(this.b.shot, { g: .8, r: rand(.95, 1.05), rev: .62 }); this.play(this.b.stone, { g: .16, r: 2.4, hp: 2500, rev: 0, at: .028 }) }
  shotAt(p) { if (!this.ctx) return; const d = Math.hypot(p.x - this.lx, p.z - this.lz); this.play(this.b.shot, { g: 1.25, r: rand(.86, 1), pos: p, rev: .5, ref: 13 }); if (d > 22) this.play(this.b.far, { g: .8, r: rand(.9, 1.05), pos: p, rev: .7, ref: 22 }) }
  dry() { this.click(2.6, .3) }
  click(r = 1.5, g = .35, at = 0) { if (this.ctx) { this.play(this.b.stone, { g, r, hp: 900, rev: .04, at }); this.tone(1900 * r * .5, 900, .03, g * .12, 'triangle', { at }) } }
  reload(k) { if (k === 'magOut') { this.click(1.2, .4); this.play(this.b?.noise, { g: .05, dur: .14, hp: 3000, rev: 0 }) } else if (k === 'magIn') { this.click(.85, .55); this.click(1.5, .3, .05) } else if (k === 'bolt') { this.click(1.7, .5); this.click(1, .6, .045) } }
  impact(k, p) { if (!this.ctx) return; if (k === 'metal') { this.play(this.b.stone, { g: .8, r: 1.4, pos: p }); this.tone(rand(1500, 2600), rand(900, 1300), .22, .22, 'triangle', { pos: p, rev: .3 }) } else if (k === 'stone') { this.play(this.b.stone, { g: 1, r: rand(.8, 1.3), pos: p, rev: .3 }); if (Math.random() < .3) this.tone(rand(2200, 3600), rand(600, 1100), .4, .05, 'sine', { pos: p, rev: .6 }) } else if (k === 'flesh') this.play(this.b.step, { g: .9, r: .62, lp: 1100, pos: p }); else this.play(this.b.stone, { g: .75, r: k === 'wood' ? .75 : .5, lp: k === 'wood' ? 5000 : 1700, pos: p }) }
  whiz(p) { if (!this.ctx) return; this.play(this.b.noise, { g: .5, dur: .13, hp: 2300, r: rand(.9, 1.3), pos: p, rev: .1, off: rand(2) }); this.tone(rand(2600, 3800), rand(900, 1300), .11, .05, 'sawtooth', { pos: p }) }
  step(v = 1, pos, hard) { if (this.ctx) this.play(hard ? this.b.stone : this.b.step, { g: (hard ? .22 : .2) * v, r: rand(.85, 1.15), pos, rev: .04, lp: hard ? 3500 : 7000, ref: 4 }) }
  casing(p) { if (this.ctx) this.tone(rand(4200, 5600), rand(3300, 4000), .08, .03, 'triangle', { pos: p }) }
  boom(p) { if (!this.ctx) return; this.play(this.b.boom, { g: 2.4, pos: p, rev: .7, ref: 26, r: rand(.9, 1.05) }); const d = Math.hypot(p.x - this.lx, p.z - this.lz); if (d < 9) this.deafen(1 - d / 9) }
  deafen(k) { const f = this.duck.frequency, t = this.ctx.currentTime; f.cancelScheduledValues(t); f.setValueAtTime(20000 - 19300 * Math.min(1, k * 1.3), t); f.exponentialRampToValueAtTime(20000, t + 1 + k * 3); this.tone(5200, 5150, 1 + k * 2.4, .028 * k, 'sine') }
  hit(head) { this.tone(head ? 1350 : 900, head ? 1250 : 820, .05, .13, 'triangle'); if (head) this.tone(2100, 1950, .09, .1, 'triangle', { at: .035 }) }
  kill() { this.tone(620, 600, .07, .12, 'triangle'); this.tone(930, 910, .13, .12, 'triangle', { at: .06 }) }
  hurt() { if (this.ctx) { this.play(this.b.step, { g: .9, r: .5, lp: 700, rev: 0 }); this.tone(130, 55, .18, .4) } }
  heart() { this.tone(62, 40, .12, .5); this.tone(56, 36, .14, .36, 'sine', { at: .17 }) }
  pickup() { this.click(1.3, .35); this.click(1.7, .3, .09) }
  ui() { this.tone(520, 500, .05, .07, 'triangle') }
  radio(up = true) { if (!this.ctx) return; this.play(this.b.noise, { g: .07, dur: .34, hp: 900, lp: 3200, rev: 0, off: rand(2) }); for (let i = 0; i < 3; i++) this.tone(up ? 700 + i * 210 : 1100 - i * 210, up ? 700 + i * 210 : 1100 - i * 210, .1, .07, 'square', { at: .06 + i * .11 }) }
  ambient() {
    const c = this.ctx, loop = (f, q, g, lfo, dep, type = 'bandpass') => { const s = c.createBufferSource(); s.buffer = this.b.pink[0]; s.loop = true; s.loopEnd = s.buffer.duration - .5; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const G = c.createGain(); G.gain.value = g; const o = c.createOscillator(), D = c.createGain(); o.frequency.value = lfo; D.gain.value = dep; o.connect(D); D.connect(G.gain); s.connect(b); b.connect(G); G.connect(this.out); s.start(0, rand(3)); o.start() }
    loop(340, .5, .26, .07, .12); loop(1100, .4, .075, .11, .04); loop(4200, .6, .028, .17, .016)
    const bird = () => { if (!this.quiet) { const a = rand(6.28), p = { x: this.lx + Math.cos(a) * 24, y: this.ly + 8, z: this.lz + Math.sin(a) * 24 }, k = Math.random() * 4 | 0, f = rand(2600, 4600), n = 2 + Math.random() * 6 | 0; for (let i = 0; i < n; i++) { if (k === 0) this.tone(f, f * 1.35, .07, .12, 'sine', { pos: p, at: i * .13, rev: .5 }); else if (k === 1) this.tone(f * (i % 2 ? 1 : 1.25), f * (i % 2 ? .9 : 1.1), .12, .1, 'sine', { pos: p, at: i * .19, rev: .5 }); else if (k === 2) this.tone(f * (1 - i * .05), f * (.8 - i * .04), .1, .11, 'sine', { pos: p, at: i * .1, rev: .5 }); else if (i < 3) this.tone(720, 560, .2, .1, 'triangle', { pos: p, at: i * .42, rev: .9 }) } } this.bt = setTimeout(bird, rand(1500, 7000)) }; bird()
  }
}
