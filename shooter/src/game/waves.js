// Zusammensetzung der Wellen; rein rechnerisch, damit testbar
export const WIN_WAVE = 8
export function waveList(n, mult = 1, rnd = Math.random) {
  const total = Math.max(2, Math.round((3 + n * 2) * mult)), o = []
  const heavy = n >= 5 ? Math.floor((n - 3) / 2) : 0, snipe = n >= 3 ? Math.floor(n / 3) : 0, rush = n >= 2 ? Math.floor(total * .28) : 0
  for (let i = 0; i < heavy; i++) o.push('schwer'); for (let i = 0; i < snipe; i++) o.push('praezision'); for (let i = 0; i < rush; i++) o.push('stuermer'); while (o.length < total) o.push('schuetze')
  const head = o.pop(); for (let i = o.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [o[i], o[j]] = [o[j], o[i]] } o.unshift(head); return o
}
