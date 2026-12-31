import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'examples/**/*.test.ts', 'web/src/**/*.test.ts'] },
})
