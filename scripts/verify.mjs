// Own the entire database lifecycle. Never open a URI supplied by a caller.
import { spawn } from 'node:child_process'
import { mkdtemp, rm, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import mongoose from 'mongoose'

async function port() {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const value = server.address().port
  await new Promise((resolve) => server.close(resolve))
  return value
}
const browser = process.argv[2] === 'browser'
const address = '127.0.0.1:' + (await port())
const directory = await realpath(await mkdtemp(join(tmpdir(), 'flagship-verify-')))
const uri = 'mongodb://' + address + '/flagship_test_' + randomBytes(10).toString('hex')
const env = {
  ...process.env,
  NODE_ENV: 'test',
  TEST_MONGODB_URI: uri,
  MONGODB_URI: '',
  JWT_SECRET: randomBytes(48).toString('hex'),
  PORT: String(await port()),
  CLIENT_URL: 'http://127.0.0.1:' + (await port()),
}
const children = []
function start(binary, args, options = {}) {
  const child = spawn(binary, args, { stdio: 'inherit', env, ...options })
  const exit = new Promise((resolve) => {
    child.on('error', () => {
      console.error('Unable to launch ' + binary)
      resolve(1)
    })
    child.once('exit', resolve)
  })
  children.push({ child, exit })
  return { child, exit }
}
async function ready(path) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if ((await fetch(path, { signal: AbortSignal.timeout(1500) })).ok) return
    } catch {
      /* server warming up */
    }
    await delay(150)
  }
  throw Error('Local verification server failed to start.')
}
const stop = () => children.forEach(({ child }) => child.kill('SIGTERM'))
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
try {
  const mongo = start('mongod', [
    '--replSet',
    'fsVerify',
    '--bind_ip',
    '127.0.0.1',
    '--port',
    address.split(':')[1],
    '--dbpath',
    directory,
    '--oplogSize',
    '32',
    '--wiredTigerEngineConfigString',
    'log=(file_max=2MB,prealloc=false)',
    '--logpath',
    join(directory, 'mongod.log'),
  ])
  const con = mongoose.createConnection(uri, {
    directConnection: true,
    serverSelectionTimeoutMS: 10000,
  })
  try {
    await con.asPromise()
    const admin = con.db.admin()
    if (
      !mongo.child.pid ||
      mongo.child.exitCode !== null ||
      (await admin.command({ serverStatus: 1 })).pid !== mongo.child.pid ||
      (await admin.command({ getCmdLineOpts: 1 })).parsed.storage.dbPath !== directory
    )
      throw Error('Unrecognized MongoDB process.')
    await admin.command({
      replSetInitiate: { _id: 'fsVerify', members: [{ _id: 0, host: address }] },
    })
    for (let i = 0; i < 80; i++) {
      if ((await admin.command({ hello: 1 })).isWritablePrimary) break
      if (i === 79) throw Error('No test primary')
      await delay(150)
    }
  } finally {
    await con.destroy()
  }
  if (browser) {
    start(process.execPath, ['dist/local.js'], { cwd: 'backend' })
    await ready('http://127.0.0.1:' + env.PORT + '/api/ready')
    start(
      process.execPath,
      [
        '../node_modules/vite/bin/vite.js',
        'preview',
        '--host',
        '127.0.0.1',
        '--port',
        new URL(env.CLIENT_URL).port,
        '--strictPort',
      ],
      { cwd: 'frontend' },
    )
    await ready(env.CLIENT_URL + '/api/ready')
  }
  const runner = browser
    ? ['node_modules/@playwright/test/cli.js', 'test']
    : ['node_modules/vitest/vitest.mjs', 'run']
  process.exitCode =
    (await start(process.execPath, [...runner, ...process.argv.slice(3)]).exit) ?? 1
} finally {
  for (const { child, exit } of children.reverse()) {
    if (child.exitCode === null) child.kill('SIGTERM')
    await exit
  }
  await rm(directory, { recursive: true, force: true })
}
