import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Frontend unit tests only; backend API tests run with node:test from backend/.
export default defineConfig({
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
