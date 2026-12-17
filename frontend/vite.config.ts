/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom' },
  // Auth uses HttpOnly cookies set by the backend: the proxy just forwards them.
  // `.ts.net`: reachable from a phone through `tailscale serve` (HTTPS, so the Secure cookies work).
  // 127.0.0.1: on macOS `localhost` binds IPv6 only, and `tailscale serve 5173` forwards to 127.0.0.1.
  server: { host: '127.0.0.1', proxy: { '/api': 'http://localhost:3000' }, allowedHosts: ['.ts.net'] },
})
