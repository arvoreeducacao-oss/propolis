import { existsSync } from 'node:fs'
import { startDemo } from './server.js'

try {
  const demo = await startDemo(process.env)
  if (!existsSync('dist/web'))
    console.warn('The screens are not built yet. Run `pnpm build` and start again.')
  console.log(
    `The demo is at http://localhost:${demo.address.port}. The company is invented, and it starts over each time.`,
  )
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      setTimeout(() => process.exit(0), 1000).unref()
      void demo.stop().finally(() => process.exit(0))
    })
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
