import { config } from 'dotenv'
import { readEnvironment } from '../src/config/env.js'
import { createDatabase } from '../src/config/database.js'
import { managementStore } from '../src/storage/management.js'
import { accounts } from '../src/services/accounts.js'
import { registration } from '../src/validators/management.js'
import { createDemo } from '../src/services/demo.js'

config({ quiet: true })
const env = readEnvironment(process.env)
if (
  env.NODE_ENV !== 'development' ||
  !/^mongodb:\/\/127\.0\.0\.1:\d+\/flagship_dev$/.test(env.MONGODB_URI)
)
  throw new Error('Seed requires a local 127.0.0.1 replica set and flagship_dev.')
const credentials = registration.safeParse({
  email: process.env.SEED_EMAIL,
  password: process.env.SEED_PASSWORD,
  name: 'Demo owner',
})
if (!credentials.success)
  throw new Error('Provide SEED_EMAIL and a strong SEED_PASSWORD in backend/.env.')
const db = createDatabase(env.MONGODB_URI)
try {
  const store = managementStore(db.models)
  const service = accounts(store)
  const input = credentials.data
  const account = (await store.findCredential(input.email))
    ? await service.authenticate(input)
    : await service.register(input)
  await createDemo(db.models, account.id, env.JWT_SECRET)
  console.log('Orbit Store is ready. Sign in with your seed account.')
} finally {
  await db.close()
}
