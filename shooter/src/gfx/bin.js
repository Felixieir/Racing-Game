// Binärdateien laden. Im fertigen Build liegen sie als Base64-JSON vor (siehe vite.config.js),
// weil manche Hoster .glb, .hdr und .bin nur als Download ausliefern.
export async function bin(name) {
  const r = await fetch(`./assets/${name}${import.meta.env.PROD ? '.json' : ''}`); if (!r.ok) throw new Error(`${name}: ${r.status}`)
  if (!import.meta.env.PROD) return r.arrayBuffer()
  const s = atob(await r.json()), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer
}
