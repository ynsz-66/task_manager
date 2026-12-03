import mongoose from 'mongoose'
import { createApp } from './app.ts'
import { log } from './logger.ts'
import { setupCategories } from './models/category.ts'
import { setupTasks } from './models/task.ts'
import { startReminders } from './reminders.ts'

try {
  // Single .env at the repo root (absent on Vercel: project variables are used instead).
  process.loadEnvFile(new URL('../../.env', import.meta.url))
} catch {
  // No .env: use the environment variables already set.
}

const uri = process.env.MONGODB_URI
const apiToken = process.env.API_TOKEN
const authSecret = process.env.AUTH_SECRET
const port = Number(process.env.PORT ?? 3000)
// Optional: without them the API works, only reminders are off (local dev).
const { NTFY_URL: ntfyUrl, NTFY_TOPIC: ntfyTopic, NTFY_TOKEN: ntfyToken } = process.env

if (!uri) {
  log('ERROR', 'MONGODB_URI is not set (see .env.example)')
  process.exit(1)
}
if (!apiToken) {
  log('ERROR', 'API_TOKEN is not set (see .env.example)')
  process.exit(1)
}

if (!authSecret || authSecret.length < 32) {
  log('ERROR', 'AUTH_SECRET is not set or shorter than 32 characters (openssl rand -base64 32)')
  process.exit(1)
}

await mongoose.connect(uri)
log('INFO', 'connected to MongoDB')
await setupCategories()
await setupTasks()

const app = createApp(apiToken, authSecret)
export default app

// On Vercel the function serves the exported app: no server to start, no timer (no reminders).
if (!process.env.VERCEL) {
  if (ntfyUrl && ntfyTopic) startReminders({ url: ntfyUrl, topic: ntfyTopic, token: ntfyToken || undefined })
  else log('INFO', 'NTFY_URL or NTFY_TOPIC not set: reminders disabled')

  app.listen(port, () => {
    log('INFO', `API listening on http://localhost:${port}`)
  })
}