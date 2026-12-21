import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { RuleEditor, parseDrafts } from '../src/pages/RuleEditor'
import { Toggle, Empty, Problem, confirmChange } from '../src/components/Common'
import { api } from '../src/lib/api'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it('maintains false operands and rejects malformed JSON', async () => {
  const row = { attribute: 'beta', operator: 'equals', operand: 'false', value: false }
  expect(parseDrafts([row])[0]?.operand).toBe(false)
  expect(() => parseDrafts([{ ...row, operand: 'oops' }])).toThrow('Rule 1')
  const change = vi.fn()
  render(<RuleEditor rules={[row]} change={change} />)
  await userEvent.selectOptions(screen.getByLabelText('Return'), 'true')
  expect(change).toHaveBeenCalledWith([{ ...row, value: true }])
})
it('exposes keyboard controls and honors production cancellation', async () => {
  const change = vi.fn()
  render(<Toggle label="Checkout" change={change} on={false} />)
  await userEvent.tab()
  expect(screen.getByRole('switch')).toHaveFocus()
  await userEvent.keyboard(' ')
  expect(change).toHaveBeenCalledOnce()
  vi.stubGlobal('confirm', () => false)
  expect(confirmChange('Edit', true)).toBe(false)
})
it('shows recoverable errors, empty guidance and indexed validation', async () => {
  const retry = vi.fn()
  render(
    <>
      <Empty title="No releases" />
      <Problem error={new Error('Unavailable')} retry={retry} />
    </>,
  )
  expect(screen.getByRole('alert')).toHaveTextContent('Unavailable')
  expect(screen.getByRole('heading')).toHaveTextContent('No releases')
  await userEvent.click(screen.getByRole('button'))
  expect(retry).toHaveBeenCalledOnce()
  vi.stubGlobal('fetch', async () =>
    Response.json({ error: { message: 'Invalid', fields: ['rules.1.value'] } }, { status: 400 }),
  )
  await expect(api('/fake')).rejects.toThrow('rules.1.value')
})
