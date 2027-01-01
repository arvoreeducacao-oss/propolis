import { describe, expect, it } from 'vitest'
import { recentRequests } from './recents.js'

const item = (id: string, updatedAt: string) => ({ request: { id, title: `Title of ${id}`, updatedAt } })

describe('the requests the phone app can share into', () => {
  it('lists the open ones by their last move and says which one waits for the person', () => {
    const recents = recentRequests({
      yours: [{ group: 'yours', ...item('REQ-1', '2027-01-04T10:00:00.000Z') }],
      waiting: [{ group: 'waiting', ...item('REQ-2', '2027-01-04T12:00:00.000Z') }],
      agent: [{ group: 'agent', ...item('REQ-3', '2027-01-04T11:00:00.000Z') }],
      asked: [
        { group: 'asked', reason: 'your_reply', ...item('REQ-4', '2027-01-04T13:00:00.000Z') },
        { group: 'asked', ...item('REQ-5', '2027-01-04T09:00:00.000Z') },
      ],
    })
    expect(recents.map(({ id, state }) => [id, state])).toEqual([
      ['REQ-4', 'waits'],
      ['REQ-2', undefined],
      ['REQ-3', 'works'],
      ['REQ-1', 'waits'],
      ['REQ-5', undefined],
    ])
    expect(recents[0]).toEqual({
      id: 'REQ-4',
      title: 'Title of REQ-4',
      note: 'REQ-4',
      at: Date.parse('2027-01-04T13:00:00.000Z'),
      state: 'waits',
    })
  })
})
