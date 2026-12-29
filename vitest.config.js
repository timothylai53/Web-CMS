import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// Frontend unit tests only; backend API tests run with node:test from backend/.
export default defineConfig({
  // So tests can import modules that reference .vue files (the route list)
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  test: {
    include: ['src/**/*.test.js'],
    environment: 'node'
  }
})
