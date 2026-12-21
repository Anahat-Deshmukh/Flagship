import { it, expect, describe } from 'vitest'
import { bucketFor, inRollout } from '../src/engine/rollout.js'
import { matches, parseRules } from '../src/engine/targeting.js'
import { evaluate } from '../src/engine/evaluate.js'
import { readEnvironment } from '../src/config/env.js'

it.each([
  ['checkout', 'env-1', 'user-7', 9894],
  ['checkout', 'env-2', 'user-7', 359],
  ['banner', 'env-1', 'user-7', 4510],
  ['checkout', 'env-1', '雪|☀', 9599],
  ['a:b', 'c', 'd', 1285],
  ['a', 'b:c', 'd', 5476],
] as const)('pins %s / %s / %s', (key, env, id, bucket) =>
  expect(bucketFor(key, env, id)).toBe(bucket),
)
it('keeps eligibility as a percentage grows', () => {
  let eligible = 0
  for (let i = 0; i < 100000; i++) {
    const b = bucketFor('checkout', 'env-1', String(i))
    if (
      b !== bucketFor('checkout', 'env-1', String(i)) ||
      b < 0 ||
      b >= 10000 ||
      inRollout(b, 0) ||
      !inRollout(b, 100)
    )
      throw Error('Unstable bucket')
    if (inRollout(b, 32.25)) {
      eligible++
      if (!inRollout(b, 50)) throw Error('Lost user')
    }
  }
  expect(eligible).toBe(32221)
  expect(inRollout(28, 0.29)).toBe(true)
  expect(inRollout(29, 0.29)).toBe(false)
  expect(() => inRollout(1, 1.001)).toThrow()
  expect(() => bucketFor('f', 'e', ' ')).toThrow()
})
const rule = { attribute: 'plan', operator: 'equals', operand: 'pro', value: false }
describe('targeting', () => {
  it.each([
    ['equals', 'pro', 'pro', 'Pro'],
    ['notEquals', 3, 4, '4'],
    ['contains', 'ab', 'cab', 'cAB'],
    ['greaterThan', 4, 5, 4],
    ['lessThan', 4, 3, 4],
    ['inList', [true, false], false, 'true'],
  ] as const)('%s checks own typed data', (operator, operand, yes, no) => {
    const parsed = parseRules([{ ...rule, operator, operand }])[0]!
    expect(matches(parsed, { plan: yes })).toBe(true)
    for (const wrong of [
      { plan: no },
      {},
      Object.create({ plan: yes }),
      Object.defineProperty({}, 'plan', {
        get: () => {
          throw Error('getter')
        },
      }),
    ])
      expect(matches(parsed, wrong)).toBe(false)
  })
  it.each([
    { operator: 'unknown' },
    { attribute: '__proto__' },
    { attribute: 'constructor' },
    { attribute: 'a.b' },
    { value: 1 },
    { operand: NaN },
    { operand: Infinity },
    { operator: 'inList', operand: [] },
    { operator: 'inList', operand: [1, '2'] },
    { operator: 'contains', operand: '' },
    { operator: 'lessThan', operand: '1' },
    { operand: 'a'.repeat(257) },
  ])('rejects %j', (bad) => {
    expect(() => parseRules([rule, { ...rule, ...bad }])).toThrow()
  })
  it('rejects oversized rule sets and reports indexed paths', () => {
    expect(() => parseRules(Array(51).fill(rule))).toThrow()
    expect(() => parseRules([rule, { ...rule, value: 'yes' }])).toThrowError(
      expect.objectContaining({
        issues: expect.arrayContaining([expect.objectContaining({ path: ['rules', 1, 'value'] })]),
      }),
    )
  })
})
it('preserves false-first matches, list priority, off values and safe fallback', () => {
  const input = {
    flagKey: 'a',
    environmentId: 'e',
    environment: 'dev',
    userId: 'u',
    attributes: { plan: 'pro' },
    defaultValue: true,
  }
  const settings = {
    version: 1,
    enabled: true,
    allowlist: ['u'],
    blocklist: ['u'],
    rollout: 100,
    onValue: false,
    offValue: true,
    fallbackValue: false,
    rules: parseRules([rule, { ...rule, value: true }]),
  }
  const run = (config: Partial<typeof settings>) =>
    evaluate({ ...input, configuration: { ...settings, ...config } })
  expect(run({ enabled: false })).toMatchObject({ reason: 'DISABLED', value: true })
  expect(run({})).toMatchObject({ reason: 'BLOCKLIST', value: true })
  expect(run({ blocklist: [] })).toMatchObject({ reason: 'ALLOWLIST', value: false })
  const open = { blocklist: [], allowlist: [] }
  expect(run(open)).toMatchObject({ reason: 'TARGETING_RULE', value: false })
  expect(run({ ...open, rules: [...settings.rules].reverse() }).value).toBe(true)
  expect(run({ ...open, rules: [] })).toMatchObject({ reason: 'PERCENTAGE_ROLLOUT', value: false })
  expect(run({ rules: [...settings.rules, null!] })).toMatchObject({
    reason: 'FALLBACK',
    version: null,
    value: true,
  })
  expect(evaluate({ ...input, configuration: null }).value).toBe(true)
})
it('requires dedicated loopback storage for tests', () => {
  for (const host of [
    'remote.invalid/flagship_test_bad',
    'localhost/flagship_dev',
    'localhost/flagship_test_a?x=1',
    'user@localhost/flagship_test_a',
  ]) {
    expect(() =>
      readEnvironment({ ...process.env, NODE_ENV: 'test', TEST_MONGODB_URI: 'mongodb://' + host }),
    ).toThrow(/TEST_MONGODB_URI/)
  }
})
