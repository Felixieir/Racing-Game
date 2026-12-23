import { projection } from './route.js'
import { btn, tool, icon, clock, modes, goal, money, loop, score } from './common.js'
import { instructions } from './menu.js'

function minimap(canvas, track) {
  const ctx = canvas.getContext('2d')
  const { X, Y } = projection(track)
  const route = new Path2D()
  for (const p of track.points) route.lineTo(X(p), Y(p))
  if (track.closed) route.closePath()
  return (cars) => {
    ctx.clearRect(0, 0, 300, 300)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 15
    ctx.strokeStyle = '#060912aa'
    ctx.stroke(route)
    ctx.lineWidth = 6
    ctx.strokeStyle = '#fffd'
    ctx.stroke(route)
    const finish = track.closed ? track.points[0] : track.points.at(-1)
    ctx.fillStyle = '#ffcc44'
    ctx.fillRect(X(finish) - 7, Y(finish) - 7, 14, 14)
    for (let i = cars.length - 1; i >= 0; i--) {
      const p = cars[i].position
      ctx.beginPath()
      ctx.arc(X(p), Y(p), i ? 7 : 11, 0, Math.PI * 2)
      ctx.fillStyle = i ? '#eee' : '#ff1636'
      ctx.fill()
      ctx.lineWidth = i ? 3 : 4
      ctx.strokeStyle = i ? '#222' : 'white'
      ctx.stroke()
    }
  }
}

export function hud(app, e, s, settings) {
  const touch = settings.touch === 'on' || (settings.touch === 'auto' && navigator.maxTouchPoints > 0)
  const key = (k, label, title) => `<button aria-label="${title}" data-key="${k}">${label}</button>`
  const tip = {
    jump: 'In der Luft Gas lösen und waagerecht landen',
    drift: 'Lenken und Handbremse antippen',
    drag: 'Nitro für den Start einsetzen',
    elimination: 'Der Letzte scheidet aus',
  }
  app.innerHTML = `<div class="instruments ${touch ? 'mobile' : ''}">
    <div class="position"><strong id="rank"></strong><span id="lap"></span></div>
    <div class="timer" id="timer"></div>
    <div class="tools">${tool('camera', 'Camera', 'Kamera')}${tool('reset', 'RotateCw', 'Zurücksetzen')}${tool('pause', 'Pause', 'Pause')}</div>
    <canvas id="map" width="300" height="300"></canvas>
    <div id="count"></div><div id="tip">${tip[e.mode] || (touch ? 'Links lenken · Rechts Gas geben' : 'WASD / Pfeile · Shift Nitro · Leertaste Handbremse')}</div>
    <div class="speedo"><div><strong id="speed"></strong> km/h <b id="gear"></b></div>
      <div class="meter"><i id="rpm"></i></div>
      <div class="boost">${icon('drag')}<div class="meter"><i id="nitro"></i></div><span id="damage"></span></div>
    </div>
    <div id="feedback"></div><div id="distance"></div>
    ${
      touch
        ? `<div class="arrows">${key('KeyA', icon('ChevronLeft'), 'Links')}${key('KeyD', icon('ChevronRight'), 'Rechts')}</div>
    <div class="pedals">${key('Space', 'DRIFT', 'Handbremse')}${key('KeyN', icon('drag'), 'Nitro')}${key('KeyS', icon('ArrowDown'), 'Bremsen')}${key('KeyW', icon('ArrowUp'), 'Gas')}</div>`
        : ''
    }
  </div>`
  const el = Object.fromEntries([...app.querySelectorAll('[id]')].map((node) => [node.id, node]))
  const map = minimap(el.map, s.track)
  return () => {
    const c = s.cars[0]
    el.rank.textContent = s.total > 1 ? s.rank + ' / ' + s.total : modes[e.mode]
    let detail = loop(e.mode) ? 'Runde ' + s.lap + ' / ' + e.laps : Math.floor(s.progress * 100) + ' %'
    if (e.mode === 'free') detail = Math.floor(c.distance) + ' m'
    if (e.mode === 'jump' || e.mode === 'drift')
      detail = score(e.mode, s.score) + ' / ' + score(e.mode, e.target)
    if (e.mode === 'time') detail = s.lap + '/' + e.laps + ' · ' + goal(e)
    if (s.nextCut > 0) detail = 'Ausscheidung in ' + Math.ceil(s.nextCut) + ' s'
    el.feedback.textContent =
      c.impact > 0
        ? 'Kontakt'
        : c.airborne
          ? 'In der Luft'
          : c.drift > 0.25
            ? 'Drift · ' + Math.round(c.drift * 100) + ' %'
            : c.boosting
              ? 'Nitro'
              : ''
    el.lap.textContent = detail
    el.timer.textContent = clock(s.elapsed)
    el.count.textContent = s.countdown ? Math.ceil(s.countdown) : s.elapsed < 0.7 ? 'LOS!' : ''
    el.tip.hidden = s.elapsed > 1
    el.speed.textContent = Math.round(Math.abs(c.speed) * 3.6)
    el.gear.textContent = c.gear < 0 ? 'R' : c.gear
    el.rpm.style.transform = 'scaleX(' + Math.min(c.rpm / 8100, 1) + ')'
    el.nitro.style.transform = 'scaleX(' + c.nitro + ')'
    el.damage.textContent = Math.round(100 * c.damage) + '% DMG'
    el.distance.style.transform = 'scaleX(' + s.progress + ')'
    map(s.cars)
  }
}
export function pauseMenu(e) {
  return `<div class="eyebrow">${modes[e.mode]}</div><h2>Pause</h2>
  <p>${goal(e)}</p>${btn('pause', 'Weiter', 'primary')}
  ${btn('restart', 'Neu starten', 'secondary')}
  ${btn('leave', 'Zum Menü', 'secondary')}
  <details><summary>Steuerung</summary>${instructions}</details>`
}
export function results(e, r, prize, next) {
  const result = e.mode === 'jump' || e.mode === 'drift' ? score(e.mode, r.score) : clock(r.time)
  return `<div class="eyebrow">${e.name}</div>
    <h2>${r.won ? 'Sieg!' : e.target ? 'Ziel verpasst' : 'Platz ' + r.rank}</h2>
    <p>${modes[e.mode]} · ${result}${prize.record ? ' · Neuer Rekord!' : ''}</p>
    ${prize.xp ? `<strong>+ ${money(prize.cash)} &nbsp; + ${prize.xp} XP</strong>` : ''}
    ${prize.newLevel ? `<p>Level ${prize.newLevel} erreicht${prize.unlocks.length ? ' · Neu beim Händler: ' + prize.unlocks.join(', ') : ''}</p>` : ''}
    ${next ? btn('advance', 'Weiter · ' + next.name, 'primary') : ''}
    ${btn('leave', e.id === 'quick' ? 'Zum Menü' : 'Zur Karriere', next ? 'secondary' : 'primary')}
    ${btn('restart', 'Noch einmal', 'secondary')}`
}
