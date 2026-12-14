
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],

  base: '/ia_varroa_web/',

  server: {
    port: 5173
  },

  build: {
    outDir: 'dist'
  }
})
