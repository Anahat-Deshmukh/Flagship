import bcrypt from 'bcrypt'
import type { z } from 'zod'
import type { Account, ManagementStore } from '../contracts/management.js'
import { ApiError } from '../middleware/errors.js'
import type { login, registration } from '../validators/management.js'

const cost = 12

// Allowlist response fields even when the store returns a credential record.
function publicAccount({ id, name, email, createdAt }: Account): Account {
  return { id, name, email, createdAt }
}

export function accounts(store: ManagementStore) {
  return {
    async register({ email, name, password }: z.output<typeof registration>) {
      const passwordHash = await bcrypt.hash(password, cost)
      const account = await store.createAccount({ email, name, passwordHash })
      if (!account) throw new ApiError(409, 'EMAIL_IN_USE', 'Email is already registered.')
      return publicAccount(account)
    },
    async authenticate({ email, password }: z.output<typeof login>) {
      const credential = await store.findCredential(email)
      // Do comparable work even for an unknown account.
      if (!credential) await bcrypt.hash(password, cost)
      if (!credential || !(await bcrypt.compare(password, credential.passwordHash))) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
      }
      return publicAccount(credential)
    },
    async current(id: string) {
      const account = await store.getAccount(id)
      return account ? publicAccount(account) : null
    },
    async rename(id: string, name: string) {
      const account = await store.renameAccount(id, name)
      if (!account) throw new ApiError(401, 'SESSION_EXPIRED', 'Please sign in again.')
      return publicAccount(account)
    },
  }
}
