import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Always one copy of React. On Windows the same package can be reached through
    // "c:\" and "C:\" paths, which would otherwise bundle React twice and break hooks.
    dedupe: ['react', 'react-dom', 'react-router', 'react-router-dom', '@tanstack/react-query'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('../shared/src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Same-origin API in development so session cookies just work
      '/api': { target: 'http://localhost:4000', changeOrigin: false },
    },
  },
})
