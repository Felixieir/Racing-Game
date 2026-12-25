// Emblems (metres) and logotypes (strokes in units of the cap height) of the super cars.
import { word } from './brands-sport.js'

// three tiles of a mosaic: up, down, up
const tiles = (s, h, gap) =>
  [[[0, 0], [s, 0], [s / 2, h]], [[s, 0], [s * 1.5, h], [s / 2, h]], [[s, 0], [s * 2, 0], [s * 1.5, h]]].map(t => {
    const mid = [0, 1].map(k => (t[0][k] + t[1][k] + t[2][k]) / 3)
    return t.map(p => [0, 1].map(k => mid[k] + (p[k] - mid[k]) * (1 - gap) - (k ? h / 2 : s)))
  })

/** TESSERA: a strip of three triangular tiles. */
export const TESSERA = {
  emblem: tiles(0.058, 0.05, 0.15),
  logo: word('TESSERA', { bar: false, gap: 0.42 })
}
/** V10 in the angular letters of VOLTAR. */
export const V10 = [
  [[0, 1], [0.4, 0], [0.8, 1]],
  [[1.02, 0.78], [1.26, 1], [1.26, 0]],
  [[1.58, 0.24], [1.58, 0.76], [1.78, 1], [2.12, 1], [2.32, 0.76], [2.32, 0.24], [2.12, 0], [1.78, 0], [1.58, 0.24]]
]
/** AERA and the race car R7. */
export const AERA = {
  logo: word('AERA', { bar: false, gap: 0.4 }),
  rx: [[[0, 0], [0, 1], [0.5, 1], [0.66, 0.84], [0.66, 0.6], [0.5, 0.44], [0, 0.44]], [[0.36, 0.44], [0.68, 0]], [[1.0, 0], [1.72, 1]], [[1.0, 1], [1.72, 0]]],
  r7: [[[0, 0], [0, 1], [0.5, 1], [0.66, 0.84], [0.66, 0.6], [0.5, 0.44], [0, 0.44]], [[0.36, 0.44], [0.68, 0]], [[1.02, 1], [1.7, 1], [1.28, 0]]]
}
