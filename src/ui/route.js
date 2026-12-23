import { makeTrack } from '../game/tracks.js'
import { trackName } from './common.js'

// Projection shared by the vehicle HUD and the route preview. +Z points down.
export function projection({ points }) {
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...zs),
    bottom = Math.max(...zs)
  const scale = 258 / Math.max(right - left, bottom - top)
  return {
    X: (p) => 150 + (p.x - (right + left) / 2) * scale,
    Y: (p) => 150 + (p.z - (bottom + top) / 2) * scale,
  }
}

export function previewRoute(e) {
  const track = makeTrack(e.trackId, e.mode)
  const { X, Y } = projection(track)
  const start = track.points[0]
  const end = track.points.at(-1)
  const path = track.points
    .filter((_, i) => !(i % 3))
    .concat(end)
    .map((p) => Math.round(X(p)) + ',' + Math.round(Y(p)))
    .join(' ')
  const ramp = track.ramps[0]
  const metres = Math.round(e.mode === 'drag' ? track.length - 3 : track.length * e.laps)
  const detail = ramp ? 'Rampe · ' + ramp.height + ' m Höhe' : metres.toLocaleString('de-DE') + ' m'
  return `<div class="route">
    <svg viewBox="0 0 300 300" aria-label="Streckenverlauf" role="img">
      <path d="M ${path} ${track.closed ? 'Z' : ''}" stroke="#fff" stroke-width="9" stroke-linejoin="round" fill="none"/>
      <circle cx="${X(start)}" cy="${Y(start)}" r="15" stroke="#fff" stroke-width="5" fill="#ff1636"/>
      ${track.closed ? '' : `<circle cx="${X(end)}" cy="${Y(end)}" r="12" fill="#ffcb60"/>`}
    </svg>
    <div><strong>${trackName(e.trackId)}</strong><small>${detail}</small></div>
  </div>`
}
