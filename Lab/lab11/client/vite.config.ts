import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Same-origin in dev: the backend's CORS allowlist (CLIENT_ORIGIN) can stay empty.
    // The E2E suite points it at its own API server through API_PROXY_TARGET.
    proxy: {
      '/api': process.env['API_PROXY_TARGET'] ?? 'http://localhost:5000',
    },
  },
})
