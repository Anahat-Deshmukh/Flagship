import type { ManagementStore, ProjectChange, ProjectDraft } from '../contracts/management.js'
import { ApiError } from '../middleware/errors.js'

function missing() {
  return new ApiError(404, 'PROJECT_NOT_FOUND', 'Project not found.')
}

export function projects(store: ManagementStore) {
  return {
    create(ownerId: string, draft: ProjectDraft) {
      const defaults = ['Development', 'Staging', 'Production'].map((name) => ({
        name,
        key: name.toLowerCase(),
      }))
      return store.createProject(ownerId, draft, defaults)
    },

    async list(ownerId: string, page: number, limit: number) {
      const { items, total } = await store.listProjects(ownerId, page, limit)
      return { items, total, page, limit }
    },

    async get(ownerId: string, projectId: string) {
      const project = await store.getProject(ownerId, projectId)
      if (!project) throw missing()
      return project
    },

    async change(ownerId: string, projectId: string, version: number, change: ProjectChange) {
      const result = await store.changeProject(ownerId, projectId, version, change)
      switch (result.status) {
        case 'missing':
          throw missing()
        case 'stale':
          throw new ApiError(409, 'STALE_PROJECT', 'The project changed. Refresh and try again.')
        case 'duplicateEnvironment':
          throw new ApiError(409, 'DUPLICATE_ENVIRONMENT', 'Environment key already exists.')
        case 'updated':
          return result.project
      }
    },
  }
}
