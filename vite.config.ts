import { defineConfig } from 'vite'

const local = '127.0.0.1'
export default defineConfig({
  server: { host: local },
  worker: { format: 'es' },
  preview: { host: local },
})
