// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NOW, deal, game, hp, human, shared } from '../../store/fixtures'
import { addFriend, addRecord, reloadStore, saveProfile } from '../../store/store'
import { FriendPage } from './Friends'
import { History } from './History'
import { RecordRow } from './records'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const me = human('me', 'Me')
const pat = human('p1', 'Pat')
const rae = human('r1', 'Rae')
const sam = human('s1', 'Sam')
const mia = human('m1', 'Mia')
const quinn = human('q1', 'Quinn')
const ron = human('ro', 'Ron')

const four = () => deal(4, { dealer: 0, hands: [hp(8, 8), hp(6, 6), hp(4, 4), hp(2, 2)], crib: hp(4, 4), pegged: [3, 2, 1, 0] })
/** Pat pegged out: Me and Pat beat Rae and Sam. */
const pairs = game({ id: 'a', endedAt: NOW - 20, seats: [me, rae, pat, sam], mySeat: 0, pairs: true, scores: [121, 90, 121, 90], winner: 2, skunks: [0, 1, 0, 1], history: [four()] })
const five = game({
  id: 'b', endedAt: NOW - 10, seats: [shared(me, mia), shared(pat, quinn), ron], mySeat: 0, scores: [60, 121, 70], winner: 1, skunks: [1, 0, 0],
  history: [deal(3, { dealer: 0, hands: [hp(8, 8), hp(6, 6), hp(4, 4)], crib: hp(4, 4), pegged: [3, 2, 1] })],
})
const six = game({
  id: 'c', endedAt: NOW, seats: [me, rae, pat, sam, ron, mia], mySeat: 0, scores: [50, 60, 70, 121, 80, 90], winner: 3, skunks: [1, 1, 1, 0, 1, 1],
  history: [deal(6, { dealer: 0, hands: new Array(6).fill(hp(4, 4)), crib: hp(4, 4), pegged: [1, 1, 1, 1, 1, 1], short: [0, 3] })],
})

let host: HTMLDivElement
let root: Root
const show = (el: React.ReactElement) => { act(() => root.render(el)) }
beforeEach(() => {
  localStorage.clear()
  reloadStore()
  saveProfile({ name: 'Me', avatar: 'preset:fox' })
  for (const r of [pairs, five, six]) addRecord(r)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('games with pairs on the screens', () => {
  it('a list row says Won when my partner pegged out, and names only the other pair', () => {
    show(<RecordRow r={pairs} />)
    expect(host.textContent).toContain('Rae, Sam')
    expect(host.textContent).not.toContain('Pat')
    expect(host.textContent).toContain('Won')
    expect(host.textContent).toContain('121 to 90')
    expect(host.textContent).toContain('Skunk')
  })

  it('the review names the winning side and counts people', () => {
    show(<History id="a" />)
    expect(host.textContent).toContain('You won')
    expect(host.textContent).toContain('4 players in pairs')
    expect(host.textContent).toContain('By 31 points')
    expect(host.textContent?.match(/Winner/g)).toHaveLength(2)
    show(<History id="b" />)
    expect(host.textContent).toContain('Pat and Quinn won')
    expect(host.textContent).toContain('5 players in pairs')
    expect(host.textContent).toContain("Shares Me's hand")
    expect(host.textContent?.match(/Winner/g)).toHaveLength(1)
    show(<History id="c" />)
    expect(host.textContent).toContain('Sam won')
    expect(host.textContent).toContain('6 players')
    expect(host.textContent).not.toContain('in pairs')
  })

  it('colours a seat by its side', () => {
    show(<History id="a" />)
    const dots = [...host.querySelectorAll<HTMLElement>('.peg-dot')].map(d => d.style.background)
    expect(dots.sort()).toEqual(['var(--peg-0)', 'var(--peg-0)', 'var(--peg-1)', 'var(--peg-1)'])
  })

  it('a friend who was my partner is not a win or a loss against them', () => {
    act(() => { addFriend({ id: 'p1', name: 'Pat', avatar: 'preset:owl' }); addFriend({ id: 'r1', name: 'Rae', avatar: 'preset:owl' }) })
    show(<FriendPage id="p1" />)
    // Pat was my partner in game a (not counted) and an opponent in b, which Pat won, and c, which Sam won.
    expect(host.querySelector('.h2h-score')?.textContent).toBe('0 : 1')
    expect(host.textContent).toContain('Played together: 1')
    // Rae was against me in a, which I won, and in c, which neither of us won.
    show(<FriendPage id="r1" />)
    expect(host.querySelector('.h2h-score')?.textContent).toBe('1 : 0')
    expect(host.textContent).not.toContain('Played together')
  })
})
