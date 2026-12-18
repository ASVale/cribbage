import { describe, expect, it } from 'vitest'
import { PEOPLE } from '../kit/people'
import { courtPerson } from './court'

// Cards: rank = c % 13 (10 jack, 11 queen, 12 king); suit = floor(c / 13) (0 spade, 1 heart, 2 club, 3 diamond).
const who = (rank: number) => [0, 1, 2, 3].map(suit => courtPerson(rank, suit))

describe('the family deck', () => {
  it('puts Jack on the red jacks and Adam on the black jacks', () => {
    expect(who(10)).toEqual(['adam', 'jack', 'adam', 'jack'])
  })
  it('puts Rachel on the red queens and Helena on the black queens', () => {
    expect(who(11)).toEqual(['helena', 'rachel', 'helena', 'rachel'])
  })
  it('puts Simon on the red kings and Richard on the black kings', () => {
    expect(who(12)).toEqual(['richard', 'simon', 'richard', 'simon'])
  })
  it('names only people who have a drawing', () => {
    const ids = PEOPLE.map(p => p.id)
    for (const rank of [10, 11, 12]) for (const id of who(rank)) expect(ids).toContain(id)
  })
})
