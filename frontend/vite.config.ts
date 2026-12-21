import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  const port =
    command === 'serve'
      ? loadEnv(mode, fileURLToPath(new URL('../backend', import.meta.url)), 'PORT').PORT
      : undefined
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src/', import.meta.url)) } },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target: `http://127.0.0.1:${port || 5050}` } },
    },
  }
})
