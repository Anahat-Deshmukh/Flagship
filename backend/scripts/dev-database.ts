// Optional local-only helper. No application credentials, seed data or Atlas access.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'

if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
  throw new Error('The local database helper is only for development.')
}
const directory = fileURLToPath(new URL('../.flagship.local', import.meta.url))
const marker = join(directory, '.flagship-development')
if (!existsSync(directory)) {
  mkdirSync(directory, { mode: 0o700 })
  writeFileSync(marker, 'Flagship local replica set\n', { flag: 'wx' })
}
if (!existsSync(marker)) throw new Error('Unrecognized directory. Refusing to use it.')

const address = '127.0.0.1:27941'
const replica = 'flagshipLocal'
const server = spawn(
  'mongod',
  [
    '--replSet',
    replica,
    '--dbpath',
    directory,
    '--bind_ip',
    '127.0.0.1',
    '--port',
    '27941',
    '--oplogSize',
    '64',
    '--logpath',
    join(directory, 'mongod.log'),
    '--logappend',
  ],
  { stdio: 'inherit' },
)

server.once('error', () =>
  console.error('Could not start mongod. Install MongoDB Community Server.'),
)
server.once('exit', (code) => {
  if (code) process.exitCode = code
})
process.once('SIGINT', () => server.kill('SIGINT'))
process.once('SIGTERM', () => server.kill('SIGTERM'))

const connection = mongoose.createConnection('mongodb://' + address + '/flagship_dev', {
  directConnection: true,
  serverSelectionTimeoutMS: 8000,
})
try {
  await connection.asPromise()
  const admin = connection.db!.admin()
  const options = await admin.command({ getCmdLineOpts: 1 })
  if (
    !server.pid ||
    server.exitCode !== null ||
    options.parsed.storage.dbPath !== directory ||
    (await admin.command({ serverStatus: 1 })).pid !== server.pid
  ) {
    throw new Error('Port 27941 does not belong to the new development process.')
  }
  const hello = await admin.command({ hello: 1 })
  if (!hello.setName && hello.isreplicaset) {
    await admin.command({ replSetInitiate: { _id: replica, members: [{ _id: 0, host: address }] } })
  }
  console.log('Local replica set started on 127.0.0.1:27941. Leave this terminal open.')
} catch (error) {
  server.kill('SIGTERM')
  throw error
} finally {
  await connection.close()
}
