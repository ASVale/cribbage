import { describe, expect, it } from 'vitest'
import { addPoints, newBoard, parseBoard, placePeg, scores, setTotal, undo, winnerOf, type BoardGame } from './model'

const start = (target: 121 | 61 = 121) =>
  newBoard({ target, style: 'walnut', players: [{ name: 'Ann', colour: 'red' }, { name: 'Bob', colour: 'blue' }] })

describe('board-only mode', () => {
  it('leapfrogs: the back peg jumps past the front one', () => {
    let g = addPoints(start(), 0, 5)
    expect(g.pegs[0]).toEqual([5, 0])
    g = addPoints(g, 0, 8)
    expect(g.pegs[0]).toEqual([5, 13])
    g = addPoints(g, 0, 2)
    expect(g.pegs[0]).toEqual([15, 13])
    expect(scores(g)).toEqual([15, 0])
  })

  it('stops at the last hole, then takes no more points', () => {
    let g = setTotal(start(61), 1, 58)
    g = addPoints(g, 1, 12)
    expect(scores(g)).toEqual([0, 61])
    expect(winnerOf(g)).toBe(1)
    expect(addPoints(g, 0, 4)).toBe(g)
  })

  it('corrects a total downwards without crossing the pegs', () => {
    const g = addPoints(addPoints(start(), 0, 10), 0, 6)   // pegs on 10 and 16
    expect(setTotal(g, 0, 14).pegs[0]).toEqual([10, 14])
    expect(setTotal(g, 0, 7).pegs[0]).toEqual([6, 7])
    expect(setTotal(g, 0, 0).pegs[0]).toEqual([0, 0])
    expect(setTotal(g, 0, 16)).toBe(g)
  })

  it('places a dragged peg, but never two in one hole', () => {
    const g = placePeg(start(), 0, 1, 9)
    expect(g.pegs[0]).toEqual([0, 9])
    expect(placePeg(g, 0, 0, 9)).toBe(g)
    expect(placePeg(g, 0, 0, 500).pegs[0]).toEqual([121, 9])
    expect(placePeg(g, 1, 0, 9).pegs[1]).toEqual([9, 0])
  })

  it('undoes one step at a time, also after a win', () => {
    const a = addPoints(start(61), 0, 30), b = addPoints(a, 0, 31)
    expect(winnerOf(b)).toBe(0)
    expect(undo(b).pegs).toEqual(a.pegs)
    expect(undo(undo(b)).pegs).toEqual(start(61).pegs)
    const g = start()
    expect(undo(g)).toBe(g)
  })

  it('ignores nothing, zero and negative points', () => {
    const g = start()
    for (const n of [0, -3, NaN]) expect(addPoints(g, 0, n)).toBe(g)
  })

  it('reads back what it saved and refuses anything else', () => {
    const g = addPoints(start(), 0, 5)
    expect(parseBoard(JSON.stringify(g))).toEqual(g)
    const bad = (x: Partial<Record<keyof BoardGame, unknown>>) => parseBoard(JSON.stringify({ ...g, ...x }))
    expect(parseBoard(null)).toBeNull()
    expect(parseBoard('{')).toBeNull()
    expect(bad({ target: 100 })).toBeNull()
    expect(bad({ style: 'glass' })).toBeNull()
    expect(bad({ pegs: [[0, 0]] })).toBeNull()
    expect(bad({ pegs: [[0, 999], [0, 0]] })).toBeNull()
    expect(bad({ players: [{ name: 'Ann', colour: 'mud' }, { name: 'Bob', colour: 'blue' }] })).toBeNull()
  })
})
