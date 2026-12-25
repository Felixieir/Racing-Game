export default {
  base: '/Racing-Game/',
  build: {
    target: 'safari16',
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Keep the r180 renderer and math libraries cacheable across gameplay changes.
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
          if (id.endsWith('/three/build/three.module.js')) return 'three-webgl'
        },
      },
    },
  },
}
