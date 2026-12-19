import { describe, expect, it } from 'vitest'
import { addPoints, COLOUR_KEYS, freeColour, MAX_PLAYERS, newBoard, parseBoard, placePeg, scores, setTotal, START_COLOURS, undo, winnerOf, type BoardGame, type BoardPlayer } from './model'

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

describe('boards of two to six players', () => {
  const players = (n: number): BoardPlayer[] => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, colour: START_COLOURS[i] }))
  const board = (n: number, target: 121 | 61 = 121) => newBoard({ target, style: 'walnut', players: players(n) })

  for (const n of [2, 3, 4, 5, 6]) {
    it(`${n} players: set up, scored, saved and read back, each on their own pegs`, () => {
      let g = board(n)
      expect(g.pegs).toHaveLength(n)
      for (let i = 0; i < n; i++) g = addPoints(g, i, 5 + i * 7)
      expect(scores(g)).toEqual(Array.from({ length: n }, (_, i) => 5 + i * 7))
      expect(parseBoard(JSON.stringify(g))).toEqual(g)
      expect(winnerOf(setTotal(g, n - 1, 200))).toBe(n - 1)
    })
  }

  it('refuses one player, seven, and pegs that do not match the players', () => {
    for (const n of [0, 1, 7]) expect(parseBoard(JSON.stringify(board(n)))).toBeNull()
    const six = board(6)
    expect(parseBoard(JSON.stringify({ ...six, pegs: six.pegs.slice(0, 5) }))).toBeNull()
    expect(parseBoard(JSON.stringify({ ...six, past: [six.pegs.slice(0, 3)] }))).toBeNull()
    expect(parseBoard(JSON.stringify({ ...six, players: 'six' }))).toBeNull()
  })

  it('still reads a board saved by an older version with two or three players', () => {
    const old2 = '{"v":1,"target":121,"style":"walnut","players":[{"name":"Ann","colour":"red"},{"name":"Bob","colour":"blue"}],"pegs":[[0,12],[3,0]],"past":[[[0,0],[0,0]]]}'
    const old3 = '{"v":1,"target":61,"style":"maple","players":[{"name":"","colour":"red"},{"name":"B","colour":"blue"},{"name":"C","colour":"gold"}],"pegs":[[0,0],[0,0],[0,0]],"past":[]}'
    expect(parseBoard(old2)?.players).toHaveLength(2)
    expect(scores(parseBoard(old2)!)).toEqual([12, 3])
    expect(parseBoard(old3)?.players).toHaveLength(3)
  })

  it('gives new players colours nobody has, six of them all different', () => {
    const out: BoardPlayer[] = []
    while (out.length < MAX_PLAYERS) out.push({ name: '', colour: freeColour(out) })
    expect(new Set(out.map(p => p.colour)).size).toBe(6)
    expect(out.slice(0, 3).map(p => p.colour)).toEqual(['red', 'blue', 'gold'])
    expect(START_COLOURS.every(c => COLOUR_KEYS.includes(c))).toBe(true)
    // With the usual six taken, a seventh colour is still on offer for anyone who swaps.
    expect(COLOUR_KEYS.length).toBeGreaterThanOrEqual(MAX_PLAYERS)
    expect(freeColour([{ colour: 'red' }, { colour: 'blue' }])).toBe('gold')
  })
})
