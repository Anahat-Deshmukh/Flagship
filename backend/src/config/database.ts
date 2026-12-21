import mongoose from 'mongoose'
import { initializeModels, type Models } from '../models/index.js'
import { ApiError } from '../middleware/errors.js'

// Only publish a connection to handlers after the uniqueness constraints are ready.
export function createDatabase(uri: string) {
  let pending: Promise<Models> | undefined

  async function open() {
    const connection = mongoose.createConnection(uri, {
      bufferCommands: false,
      maxPoolSize: 5,
      minPoolSize: 0,
      maxIdleTimeMS: 60_000,
      serverSelectionTimeoutMS: 4_000,
    })
    try {
      await connection.asPromise()
      const topology = await connection.db!.admin().command({ hello: 1 })
      if (!topology.setName && topology.msg !== 'isdbgrid') {
        throw new ApiError(503, 'TRANSACTIONS_REQUIRED', 'Use a MongoDB replica set or Atlas.')
      }
      return await initializeModels(connection)
    } catch (error) {
      await connection.destroy().catch(() => undefined)
      throw error
    }
  }

  function models() {
    pending ??= open().catch((error) => {
      pending = undefined
      if (error instanceof ApiError) throw error
      throw new ApiError(503, 'DATABASE_UNAVAILABLE', 'Database initialization failed.')
    })
    return pending
  }

  return {
    models,
    async ping() {
      const { connection } = await models()
      await connection.db!.command({ ping: 1 }, { timeoutMS: 5000 })
    },
    async close() {
      const ready = await pending
      pending = undefined
      await ready?.connection.destroy()
    },
  }
}

export type Database = ReturnType<typeof createDatabase>
