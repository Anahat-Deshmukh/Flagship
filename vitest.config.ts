import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./frontend/src/', import.meta.url)) } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'server',
          include: ['{backend,packages/sdk}/tests/**/*.{spec,test}.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'web',
          include: ['frontend/tests/**/*.{spec,test}.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
    ],
  },
})
