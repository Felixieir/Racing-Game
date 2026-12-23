import { clamp } from '../world/util.js'
const $ = id => document.getElementById(id), set = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }
export class Hud {
  constructor() {
    for (const k of ['hud', 'hp', 'hpbar', 'mag', 'ammo', 'nades', 'wave', 'foes', 'score', 'cross', 'marker', 'feed', 'banner', 'btitle', 'btext', 'prompt', 'note', 'dirs', 'compass', 'mode', 'stam', 'warn']) this[k] = $(k)
    const c = this.compass; this.ctx = c.getContext('2d'); this.dmg = []; this.gap = 0
  }
  show(v) { this.hud.hidden = !v }
  reset() { this.feed.textContent = ''; this.dmg.forEach(d => d.el.remove()); this.dmg.length = 0; this.banner.className = ''; this.note.className = '' }
  banner_(t, s) { this.btitle.textContent = t; this.btext.textContent = s || ''; const b = $('banner'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on') }
  note_(t) { const n = $('note'); n.textContent = t; n.classList.remove('on'); void n.offsetWidth; n.classList.add('on') }
  hit(head, kill) { const m = this.marker; m.setAttribute('class', ''); void m.getBoundingClientRect(); m.setAttribute('class', 'on' + (head ? ' head' : '') + (kill ? ' kill' : '')) }
  feed_(n, p, x) { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = '+' + p; s.textContent = n + (x.length ? ' · ' + x.join(' · ') : ''); d.append(s, b); this.feed.prepend(d); while (this.feed.children.length > 4) this.feed.lastChild.remove(); setTimeout(() => d.remove(), 4200) }
  damage(a) { const el = document.createElement('i'); this.dirs.append(el); this.dmg.push({ a, t: 0, el }); if (this.dmg.length > 5) this.dmg.shift().el.remove() }
  update(g, dt) {
    const P = g.player, S = P.vm.S; set(this.hp, Math.ceil(P.hp)); this.hpbar.style.transform = `scaleX(${P.hp / 100})`; this.hud.classList.toggle('low', P.hp < 35); set(this.mag, P.mag); this.mag.classList.toggle('few', P.mag <= 8); set(this.ammo, P.ammo); set(this.nades, P.nades); set(this.mode, P.semi ? 'Einzel' : 'Dauer'); this.stam.style.transform = `scaleX(${P.stam})`; this.stam.style.opacity = P.stam < .99 ? 1 : 0
    set(this.wave, g.wave ? 'Welle ' + g.wave : 'Vorbereitung'); const n = g.queue.length + g.alive; set(this.foes, n ? n + (n === 1 ? ' Gegner' : ' Gegner') : 'Nächste Welle in ' + Math.max(1, Math.ceil(g.rest)) + ' s'); set(this.score, g.score.toLocaleString('de-DE'))
    const gap = 9 + P.speed * 3.2 + P.heat * 16 + (P.ground ? 0 : 16) - (P.crouched ? 4 : 0); this.gap += (gap - this.gap) * Math.min(1, dt * 16); this.cross.style.setProperty('--g', this.gap.toFixed(1) + 'px'); this.cross.style.opacity = S.ads > .35 || S.sprint > .4 || P.reloading || P.dead ? 0 : .9
    for (let i = this.dmg.length - 1; i >= 0; i--) { const d = this.dmg[i]; d.t += dt; if (d.t > 1.6) { d.el.remove(); this.dmg.splice(i, 1); continue } d.el.style.transform = `rotate(${((P.yaw - d.a) * 57.3).toFixed(1)}deg)`; d.el.style.opacity = 1 - d.t / 1.6 }
    this.warn.hidden = P.out <= 0 || g.state !== 'play'; this.drawCompass(g)
  }
  drawCompass(g) {
    const c = this.compass, x = this.ctx, r = Math.min(2, devicePixelRatio), W = c.clientWidth, H = c.clientHeight; if (!W) return; if (c.width !== W * r) { c.width = W * r; c.height = H * r } x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H); const P = g.player, deg = ((-P.yaw * 57.2958) % 360 + 360) % 360, k = W / 130, L = { 0: 'N', 45: 'NO', 90: 'O', 135: 'SO', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }
    x.textAlign = 'center'; x.shadowColor = 'rgba(0,0,0,.65)'; x.shadowBlur = 4; const f = d => clamp(1.25 - Math.abs(d) / 52, 0, 1)
    for (let a = Math.ceil((deg - 65) / 5) * 5; a <= deg + 65; a += 5) { const q = (a % 360 + 360) % 360, d = a - deg, X = W / 2 + d * k; x.globalAlpha = f(d); x.fillStyle = '#f3efe4'; if (L[q]) { x.font = `${q % 90 ? 500 : 700} ${q % 90 ? 13 : 16}px "Barlow Semi Condensed",sans-serif`; x.fillText(L[q], X, 17) } else x.fillRect(X - .5, q % 15 ? 9 : 6, 1, q % 15 ? 4 : 9) }
    const mark = (px, pz, col, box) => { const b = Math.atan2(px - P.pos.x, -(pz - P.pos.z)) * 57.2958; let d = ((b - deg) % 360 + 540) % 360 - 180; if (Math.abs(d) > 62) return; x.globalAlpha = f(d); x.fillStyle = col; const X = W / 2 + d * k; if (box) x.fillRect(X - 3.5, 23, 7, 6); else { x.beginPath(); x.moveTo(X, 30); x.lineTo(X - 4, 23); x.lineTo(X + 4, 23); x.fill() } }
    for (const a of g.L.props.ammo) mark(a.x, a.z, '#cfe08a', true); for (const e of g.enemies) if (!e.dead && (e.lostT < 2.5 || g.queue.length + g.alive <= 2)) mark(e.pos.x, e.pos.z, '#ff6a4d'); x.globalAlpha = 1
  }
}
// Kurzform-Methoden neben gleichnamigen Elementen
export const wrapHud = h => ({ hit: (a, b) => h.hit(a, b), feed: (a, b, c) => h.feed_(a, b, c), banner: (a, b) => h.banner_(a, b), note: t => h.note_(t), prompt: t => { if (h._p !== t) { h._p = t; h.prompt.hidden = !t; h.prompt.lastElementChild.textContent = t } }, damage: a => h.damage(a), reset: () => h.reset(), update: (g, dt) => h.update(g, dt), show: v => h.show(v) })
