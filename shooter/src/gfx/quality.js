// Qualitätsstufen; radius/grass = Bodenbewuchs, lod = Baum-LOD-Distanzen, vol = Schritte des volumetrischen Lichts
export const TIERS = {
  niedrig: { dpr: .8, msaa: 0, shadow: 2048, shadowDyn: 512, taps: 5, ao: 0, vol: 10, grass: .45, radius: 20, lod: [9, 32] },
  mittel: { dpr: 1, msaa: 2, shadow: 4096, shadowDyn: 1024, taps: 9, ao: 9, vol: 16, grass: .75, radius: 28, lod: [16, 48] },
  hoch: { dpr: 1.25, msaa: 4, shadow: 4096, shadowDyn: 1024, taps: 13, ao: 13, vol: 24, grass: 1, radius: 36, lod: [24, 62] },
  ultra: { dpr: 2, msaa: 4, shadow: 8192, shadowDyn: 2048, taps: 18, ao: 18, vol: 36, grass: 1.35, radius: 46, lod: [38, 90] },
}
