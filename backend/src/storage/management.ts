import { Types } from 'mongoose'
import type { Account, ManagementStore, Project, WriteResult } from '../contracts/management.js'
import type { GetModels } from '../models/index.js'
import type { ProjectDocument } from '../models/project.js'
import type { UserDocument } from '../models/user.js'

function accountView(user: Omit<UserDocument, 'passwordHash'>): Account {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    createdAt: user.createdAt.toISOString(),
  }
}

export function projectView(row: ProjectDocument): Project {
  return {
    id: row._id.toString(),
    demo: row.demo,
    name: row.name,
    description: row.description,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    environments: row.environments.map(({ _id, key, name }) => ({ id: _id.toString(), key, name })),
  }
}

export function duplicateKey(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000
}

export function managementStore(models: GetModels): ManagementStore {
  return {
    async createAccount(input) {
      const { User } = await models()
      try {
        return accountView(await User.create(input))
      } catch (error) {
        if (duplicateKey(error)) return null
        throw error
      }
    },
    async findCredential(email) {
      const { User } = await models()
      const user = await User.findByEmail(email)
      return user ? { ...accountView(user), passwordHash: user.passwordHash } : null
    },
    async getAccount(id) {
      const { User } = await models()
      const user = await User.findById(id).lean()
      return user && accountView(user)
    },
    async renameAccount(id, name) {
      const { User } = await models()
      const user = await User.findByIdAndUpdate(
        id,
        { $set: { name } },
        { returnDocument: 'after', runValidators: true },
      ).lean()
      return user && accountView(user)
    },
    async createProject(ownerId, draft, defaults) {
      const { Project } = await models()
      return projectView(await Project.create({ ...draft, owner: ownerId, environments: defaults }))
    },
    async listProjects(ownerId, page, limit) {
      const { Project } = await models()
      const { items, total } = await Project.listActive(new Types.ObjectId(ownerId), page, limit)
      return { items: items.map(projectView), total }
    },
    async getProject(ownerId, id) {
      const { Project } = await models()
      const project = await Project.findOwned(new Types.ObjectId(ownerId), new Types.ObjectId(id))
      return project && projectView(project)
    },
    async changeProject(ownerId, projectId, version, change) {
      const { Project, Flag, connection } = await models()
      const owner = new Types.ObjectId(ownerId)
      const id = new Types.ObjectId(projectId)
      return connection.transaction(async (session): Promise<WriteResult> => {
        const project = await Project.applyChange(id, owner, version, change, session)
        if (!project) {
          const current = await Project.findOne({ _id: id, owner, archived: false })
            .session(session)
            .lean()
          if (!current) return { status: 'missing' }
          if (current.version !== version) return { status: 'stale' }
          return { status: 'duplicateEnvironment' }
        }
        if (change.type === 'addEnvironment') {
          const added = project.environments.at(-1)!
          // Backfill archived flags too so restoring one never leaves a missing environment.
          await Flag.updateMany(
            { project: id },
            { $push: { configurations: { environment: added._id } } },
            { session, runValidators: true },
          )
        }
        return { status: 'updated', project: projectView(project) }
      })
    },
  }
}
