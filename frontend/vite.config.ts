/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom' },
  // Auth uses HttpOnly cookies set by the backend: the proxy just forwards them.
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
