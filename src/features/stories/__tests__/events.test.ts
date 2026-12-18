import {sortEventsNewestFirst} from '../events'
import {event} from './fixtures'

describe('sortEventsNewestFirst', () => {
  it('orders events by day, newest first, from day order', () => {
    const events = ['2026-12-07', '2026-12-08', '2026-12-09'].map(day =>
      event({key: day, day}),
    )
    expect(sortEventsNewestFirst(events).map(e => e.day)).toEqual([
      '2026-12-09',
      '2026-12-08',
      '2026-12-07',
    ])
  })

  it('leaves events already newest first as they are', () => {
    const events = ['2026-12-09', '2026-11-30', '2026-11-02'].map(day =>
      event({key: day, day}),
    )
    expect(sortEventsNewestFirst(events).map(e => e.day)).toEqual([
      '2026-12-09',
      '2026-11-30',
      '2026-11-02',
    ])
  })

  it('keeps the service order within a day', () => {
    const events = [
      event({key: 'a', day: '2026-12-08'}),
      event({key: 'b', day: '2026-12-09'}),
      event({key: 'c', day: '2026-12-08'}),
      event({key: 'd', day: '2026-12-09'}),
    ]
    expect(sortEventsNewestFirst(events).map(e => e.key)).toEqual([
      'b',
      'd',
      'a',
      'c',
    ])
  })

  it('does not change the list it was given', () => {
    const events = [event({day: '2026-12-01'}), event({day: '2026-12-02'})]
    sortEventsNewestFirst(events)
    expect(events.map(e => e.day)).toEqual(['2026-12-01', '2026-12-02'])
  })
})
