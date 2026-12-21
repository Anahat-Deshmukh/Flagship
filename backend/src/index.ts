import { createApp } from './app.js'
import { createDatabase } from './config/database.js'
import { readEnvironment } from './config/env.js'

export const env = readEnvironment(process.env)
export const database = createDatabase(env.MONGODB_URI)
export default createApp(env, database.ping)
