import { expect, it } from 'vitest'
import { fromIntervals, toIntervals } from './hours-form'

it('salva e recupera horários, inclusive os que passam da meia-noite', () => {
  const week = [
    { opensAt: '18:00', closesAt: '02:00' },
    { opensAt: '11:00', closesAt: '22:00' },
    null,
    { opensAt: '18:00', closesAt: '00:00' },
    null,
    { opensAt: '18:00', closesAt: '01:00' },
    { opensAt: '18:00', closesAt: '02:00' },
  ]
  const rows = toIntervals(week)
  expect(rows.every((r) => r.closesAt > r.opensAt)).toBe(true)
  expect(fromIntervals(rows)).toEqual(week)
})
