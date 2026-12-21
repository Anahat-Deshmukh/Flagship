import type { Attributes, Evaluation, EvaluationContext } from '@flagship/sdk'

// Stable percentage assignment independent of the transport and persistence layers.
export interface Rollout {
  bucketFor(flagKey: string, environmentId: string, userId: string): number
  inRollout(bucket: number, percentage: number): boolean
}

// Implementation and the concrete Rule type are reserved for Code0 activity 3.
export interface Targeting<Rule extends { value: boolean }> {
  parseRules(input: unknown): Rule[]
  matches(rule: Rule, attributes: Attributes): boolean
}

// The evaluator receives a resolved environment and ordinary data, never a database document.
// Rule validation and matching are reserved for Code0 activity 3.
export interface EvaluationInput<Rule> extends EvaluationContext {
  flagKey: string
  environmentId: string
  environment: string
  defaultValue?: boolean
  configuration: {
    version: number
    enabled: boolean
    onValue: boolean
    offValue: boolean
    fallbackValue: boolean
    rollout: number
    allowlist: readonly string[]
    blocklist: readonly string[]
    rules: readonly Rule[]
  } | null
}

export type Evaluate<Rule> = (input: EvaluationInput<Rule>) => Evaluation
