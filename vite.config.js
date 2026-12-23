export default {
  // Relative asset URLs also work at https://<owner>.github.io/Racing-Game/.
  base: './',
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
