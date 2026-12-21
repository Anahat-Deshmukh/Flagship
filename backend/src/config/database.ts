import mongoose from 'mongoose'

// Share the in-flight handshake across concurrent requests on a warm instance.
export function createDatabase(uri: string) {
  let pending: Promise<mongoose.Connection> | undefined
  function connect() {
    if (!pending) {
      const connection = mongoose.createConnection(uri, {
        bufferCommands: false,
        maxPoolSize: 5,
        minPoolSize: 0,
        maxIdleTimeMS: 60_000,
        serverSelectionTimeoutMS: 4_000,
      })
      pending = connection.asPromise().catch(async (error) => {
        pending = undefined
        await connection.destroy().catch(() => undefined)
        throw error
      })
    }
    return pending
  }

  return {
    connect,
    async ping() {
      const { db } = await connect()
      if (!db) throw new Error('Database unavailable')
      await db.command({ ping: 1 }, { timeoutMS: 5000 })
    },
    async close() {
      const connection = await pending
      pending = undefined
      await connection?.destroy()
    },
  }
}
