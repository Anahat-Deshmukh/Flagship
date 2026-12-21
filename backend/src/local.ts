import { config } from 'dotenv'

config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env', quiet: true })
const { default: app, database, env } = await import('./index.js')
const server = app.listen(env.PORT, '127.0.0.1')
server.once('error', (error: NodeJS.ErrnoException) => {
  console.error(`Cannot listen on port ${env.PORT} (${error.code}). Check backend/.env.`)
  process.exitCode = 1
})
server.once('listening', () => {
  console.log(`Flagship API listening on http://127.0.0.1:${env.PORT}`)
})

function shutdown() {
  server.close(async () => {
    await database.close()
  })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
