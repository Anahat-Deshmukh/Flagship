import { z } from 'zod'
import type { Attributes } from '@flagship/sdk'
import type { Targeting } from './contracts.js'

const name = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/)
  .refine((key) => !Object.hasOwn(Object.prototype, key) && key !== 'prototype')
const text = z.string().max(256)
const scalar = z.union([text, z.number(), z.boolean()])
const list = z
  .array(scalar)
  .min(1)
  .max(100)
  .refine((items) => items.every((v) => typeof v === typeof items[0]))

// Inspect names before copying. Reject unsafe keys instead of silently dropping them.
export const attributes = z
  .unknown()
  .refine((input) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return false
    const entries = Object.getOwnPropertyNames(input)
    return (
      entries.length <= 50 &&
      entries.every(
        (key) =>
          name.safeParse(key).success &&
          scalar.safeParse(Object.getOwnPropertyDescriptor(input, key)?.value).success,
      )
    )
  })
  .transform((input) => input as Attributes)

const fields = { attribute: name, value: z.boolean() }
const rule = z.discriminatedUnion('operator', [
  z.strictObject({ ...fields, operator: z.enum(['equals', 'notEquals']), operand: scalar }),
  z.strictObject({ ...fields, operator: z.literal('contains'), operand: text.min(1) }),
  z.strictObject({ ...fields, operator: z.enum(['greaterThan', 'lessThan']), operand: z.number() }),
  z.strictObject({ ...fields, operator: z.literal('inList'), operand: list }),
])
export const rules = z.array(rule).max(50)
export type Rule = z.output<typeof rule>
const envelope = z.object({ rules })
export const parseRules: Targeting<Rule>['parseRules'] = (input) =>
  envelope.parse({ rules: input }).rules
export const matches: Targeting<Rule>['matches'] = (rule, attributes) => {
  const actual = Object.getOwnPropertyDescriptor(attributes, rule.attribute)?.value as unknown
  if (
    typeof actual !== 'boolean' &&
    !(typeof actual === 'string' && actual.length <= 256) &&
    !(typeof actual === 'number' && Number.isFinite(actual))
  )
    return false
  const { operand, operator } = rule
  switch (operator) {
    case 'equals':
      return actual === operand
    case 'notEquals':
      return typeof actual === typeof operand && actual !== operand
    case 'contains':
      return typeof actual === 'string' && actual.includes(operand)
    case 'greaterThan':
      return typeof actual === 'number' && actual > operand
    case 'lessThan':
      return typeof actual === 'number' && actual < operand
    case 'inList':
      return operand.includes(actual)
  }
}

export function firstMatch(rules: readonly Rule[], attributes: Attributes) {
  return rules.find((rule) => matches(rule, attributes))?.value ?? null
}
