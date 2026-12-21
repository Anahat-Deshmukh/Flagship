/** Server-side SDK contract. The HTTP implementation follows the evaluation API. */
export type Attributes = Record<string, string | number | boolean>

export interface EvaluationContext {
  userId: string
  attributes?: Attributes
}

export interface Evaluation {
  flagKey: string
  value: boolean
  enabled: boolean
  reason:
    'DISABLED' | 'BLOCKLIST' | 'ALLOWLIST' | 'TARGETING_RULE' | 'PERCENTAGE_ROLLOUT' | 'FALLBACK'
  environment: string
  version: number | null
  timestamp: string
}

export interface ClientOptions {
  apiKey: string
  baseUrl: string
  timeoutMs?: number
}

export interface FlagshipClient {
  isEnabled(flagKey: string, context: EvaluationContext, defaultValue?: boolean): Promise<boolean>
  evaluateAll(
    context: EvaluationContext,
    defaults?: Record<string, boolean>,
  ): Promise<Record<string, boolean>>
}
