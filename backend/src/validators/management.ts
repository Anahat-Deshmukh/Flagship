import { z } from 'zod'

const name = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}]+$/u)
const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
// bcrypt accepts only the first 72 bytes. Count bytes after UTF-8 encoding.
const password = z
  .string()
  .min(12)
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72)
const description = z.string().trim().max(500)
const version = z.int().positive()

export const registration = z.strictObject({ name, email, password })
export const login = z.strictObject({ email, password })
export const profile = z.strictObject({ name })

export const createProject = z.strictObject({ name, description: description.default('') })
export const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/)
  .toLowerCase()
export const projectParams = z.strictObject({ projectId: objectId })
const positiveNumber = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
export const pagination = z.strictObject({
  page: positiveNumber.pipe(z.int().max(10000)).default(1),
  limit: positiveNumber.pipe(z.int().max(100)).default(20),
})
export const editProject = z
  .strictObject({
    version,
    name: name.optional(),
    description: description.optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined)
export const archiveProject = z.strictObject({ version })
export const addEnvironment = z.strictObject({
  version,
  name,
  key: z
    .string()
    .trim()
    .toLowerCase()
    .max(48)
    .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/),
})
