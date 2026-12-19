import { describe, expect, it } from 'vitest'
import { renameCrib } from './cribName'

describe('renameCrib', () => {
  it('swaps the word and keeps the capitals', () => {
    expect(renameCrib('Your crib, 4 cards', 'box')).toBe('Your box, 4 cards')
    expect(renameCrib('Crib average', 'box')).toBe('Box average')
    expect(renameCrib('CRIB', 'box')).toBe('BOX')
    expect(renameCrib('Hands and cribs', 'box')).toBe('Hands and boxes')
    expect(renameCrib('Cribs count', 'box')).toBe('Boxes count')
    expect(renameCrib("Mum's crib.", 'box')).toBe("Mum's box.")
  })
  it('leaves cribbage and longer words alone', () => {
    expect(renameCrib('Cribbage, cribbage board, cribber', 'box')).toBe('Cribbage, cribbage board, cribber')
  })
  it('does nothing for crib', () => {
    expect(renameCrib('Your crib, Cribs and cribbage', 'crib')).toBe('Your crib, Cribs and cribbage')
  })
})
