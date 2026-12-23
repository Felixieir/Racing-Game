import { createRoad } from '../track/road.js'
export const alpine = {
  id: 'alpine',
  lighting: { base: {} },
  build({ ctx, path }) {
    createRoad(ctx, path, {})
    return { visibility: () => [1, 1], surface: { dirt: 0.004 } }
  }
}
