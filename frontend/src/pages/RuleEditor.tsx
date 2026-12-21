import { ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Rule } from '@/lib/api'
export type DraftRule = Omit<Rule, 'operand'> & { operand: string }
const operators = {
  equals: 'Equals',
  notEquals: 'Not equals',
  contains: 'Contains',
  greaterThan: 'Greater than',
  lessThan: 'Less than',
  inList: 'In list',
}
export function parseDrafts(rows: DraftRule[]): Rule[] {
  return rows.map((row, i) => {
    try {
      return { ...row, operand: JSON.parse(row.operand) }
    } catch {
      throw Error('Rule ' + (i + 1) + ' needs a JSON value. Put text in double quotes.')
    }
  })
}
export function RuleEditor({
  rules,
  change,
}: {
  rules: DraftRule[]
  change: (rules: DraftRule[]) => void
}) {
  const update = (index: number, patch: Partial<DraftRule>) =>
    change(rules.map((r, i) => (index === i ? { ...r, ...patch } : r)))
  return (
    <section className="panel stack">
      <div className="row spread">
        <h2>Targeting rules</h2>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={rules.length >= 50}
          onClick={() =>
            change([
              ...rules,
              { attribute: 'plan', operator: 'equals', operand: '"pro"', value: true },
            ])
          }
        >
          <Plus />
          Add rule
        </Button>
      </div>
      <p>
        First match wins after explicit users. Use JSON values such as <code>"pro"</code>,{' '}
        <code>42</code> or <code>["GB","IN"]</code>.
      </p>
      {rules.map((r, i) => (
        <div className="rule" key={i}>
          <label>
            Attribute
            <input
              value={r.attribute}
              required
              maxLength={64}
              onChange={(e) => update(i, { attribute: e.target.value })}
            />
          </label>
          <label>
            Operator
            <select value={r.operator} onChange={(e) => update(i, { operator: e.target.value })}>
              {Object.entries(operators).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Compare with
            <input
              required
              value={r.operand}
              onChange={(e) => update(i, { operand: e.target.value })}
            />
          </label>
          <label>
            Return
            <select
              value={String(r.value)}
              onChange={(e) => update(i, { value: e.target.value === 'true' })}
            >
              <option>true</option>
              <option>false</option>
            </select>
          </label>
          <div className="row">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={'Move rule ' + (i + 1) + ' up'}
              disabled={i === 0}
              onClick={() => {
                const next = rules.slice()
                next.splice(i, 1)
                next.splice(i - 1, 0, r)
                change(next)
              }}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={'Remove rule ' + (i + 1)}
              onClick={() => change(rules.filter((_, n) => i !== n))}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      ))}
    </section>
  )
}
