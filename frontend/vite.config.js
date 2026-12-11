import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const BACKEND = process.env.BACKEND_URL || 'http://127.0.0.1:8000'

// In development, the browser only talks to Vite; API, media and WebSocket
// traffic is proxied to Django, so everything is same-origin (no CORS).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': BACKEND,
      '/media': BACKEND,
      '/admin': BACKEND,
      '/ws': { target: BACKEND, ws: true },
    },
  },
})
