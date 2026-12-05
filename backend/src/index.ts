import { createApp } from './app.js'
import { config } from './config.js'

const app = createApp()

app.listen(config.port, () => {
  console.log(`[api] listening on http://localhost:${config.port}`)
  console.log(`[api] GitHub OAuth: ${config.github.configured ? 'configured' : 'NOT configured'}`)
  console.log(`[api] Demo mode: ${config.demoMode ? 'enabled' : 'disabled'}`)
  if (!config.github.configured && !config.demoMode) {
    console.warn('[api] No sign-in method available. Set GITHUB_CLIENT_ID/SECRET or DEMO_MODE=true.')
  }
})
