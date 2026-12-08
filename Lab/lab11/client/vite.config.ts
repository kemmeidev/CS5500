import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Same-origin in dev: the backend's CORS allowlist (CLIENT_ORIGIN) can stay empty.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
