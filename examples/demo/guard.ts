const OTHER_DATABASE = ['DATABASE_URL', 'DATA_DIR'] as const

export function demoRefusal(env: NodeJS.ProcessEnv): string | undefined {
  if (env.NODE_ENV?.trim().toLowerCase() === 'production')
    return 'The demo lets anyone in without signing in, so it does not start with NODE_ENV=production.'
  const set = OTHER_DATABASE.find((name) => env[name]?.trim())
  if (set) return `The demo only uses its own temporary database, so it does not start while ${set} is set.`
  return undefined
}
