// Domain-facing results, independent of the candidate's storage representation.
// IDs are opaque strings. Times are UTC ISO strings. Versions start at 1.
export interface Account {
  id: string
  name: string
  email: string
  createdAt: string
}
export type Credential = Account & { passwordHash: string }

export interface Environment {
  id: string
  name: string
  key: string
}

export interface Project {
  demo?: boolean
  id: string
  name: string
  description: string
  createdAt: string
  version: number
  environments: Environment[]
}

export type ProjectDraft = Pick<Project, 'name' | 'description'>
export type EnvironmentDraft = Pick<Environment, 'name' | 'key'>
export type ProjectChange =
  | { type: 'edit'; fields: Partial<ProjectDraft> }
  | { type: 'addEnvironment'; environment: EnvironmentDraft }
  | { type: 'archive' }

export type WriteResult =
  { status: 'updated'; project: Project } | { status: 'missing' | 'stale' | 'duplicateEnvironment' }

export interface ManagementStore {
  // A concurrent duplicate email must return null. Login is the only secret-bearing read.
  createAccount(input: Pick<Credential, 'email' | 'name' | 'passwordHash'>): Promise<Account | null>
  findCredential(email: string): Promise<Credential | null>
  getAccount(ownerId: string): Promise<Account | null>
  renameAccount(ownerId: string, name: string): Promise<Account | null>

  // Project reads must enforce ownership and exclude archives. Return null for absent or foreign IDs.
  createProject(
    ownerId: string,
    draft: ProjectDraft,
    defaults: EnvironmentDraft[],
  ): Promise<Project>
  listProjects(
    ownerId: string,
    page: number,
    limit: number,
  ): Promise<{ items: Project[]; total: number }>
  getProject(ownerId: string, projectId: string): Promise<Project | null>
  // Apply to an owned, active project at expectedVersion and advance its version atomically.
  changeProject(
    ownerId: string,
    projectId: string,
    expectedVersion: number,
    change: ProjectChange,
  ): Promise<WriteResult>
}
