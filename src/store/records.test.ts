// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { NOW, deal, game, hp, human } from './fixtures'
import { MAX_RECORDS } from './persist'
import { MAX_RECORD_PHOTOS, addRecord, deleteRecord, exportBackup, getData, importBackup, reloadStore } from './store'

beforeEach(() => {
  localStorage.clear()
  reloadStore()
})

const photo = (i: number) => 'data:image/png;base64,' + 'iVBORw0KGgo' + String(i).padStart(6, '0') + 'AAAA'
const rec = (i: number, avatar: string) => game({
  id: 'r' + i, mode: 'online', endedAt: NOW - 1_000_000 + i, seats: [human('me', 'Me'), human('x' + i, 'Stranger', avatar)],
  mySeat: 0, scores: [61, 20], winner: 0, target: 61, history: [deal(2, { dealer: 0, hands: [hp(4, 4), hp(2, 2)], crib: hp(1, 1), pegged: [2, 1] })],
})

describe('records from other phones', () => {
  it('caps how many different photos records can bring in', () => {
    for (let i = 0; i < MAX_RECORD_PHOTOS + 10; i++) addRecord(rec(i, photo(i)))
    const d = getData()
    expect(d.records).toHaveLength(MAX_RECORD_PHOTOS + 10)
    const photos = new Set(d.records.flatMap(r => r.seats.map(s => s.avatar)).filter(a => a.startsWith('data:')))
    expect(photos.size).toBe(MAX_RECORD_PHOTOS)
    expect(d.records[d.records.length - 1].seats[1].avatar).toMatch(/^preset:/)
    // A photo already stored is still welcome.
    addRecord(rec(999, photo(0)))
    expect(getData().records.find(r => r.id === 'r999')!.seats[1].avatar).toBe(photo(0))
  })

  it('at the record limit, the oldest compacted game makes room for a new one', () => {
    const file = JSON.parse(exportBackup())
    file.data.records = Array.from({ length: MAX_RECORDS }, (_, i) => rec(i, 'preset:fox'))
    expect(importBackup(JSON.stringify(file)).ok).toBe(true)
    expect(getData().records).toHaveLength(MAX_RECORDS)
    addRecord(rec(MAX_RECORDS, 'preset:fox'))
    const ids = getData().records.map(r => r.id)
    expect(ids).toHaveLength(MAX_RECORDS)
    expect(ids[0]).toBe('r1')
    expect(ids[ids.length - 1]).toBe('r' + MAX_RECORDS)
  })

  it('deletes a record', () => {
    addRecord(rec(1, 'preset:fox'))
    addRecord(rec(2, 'preset:fox'))
    deleteRecord('r1')
    expect(getData().records.map(r => r.id)).toEqual(['r2'])
    const before = getData()
    deleteRecord('nope')
    expect(getData()).toBe(before)
  })
})
