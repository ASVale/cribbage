import { useSyncExternalStore } from 'react'
import { seasonOf, today } from '../../store/season'
import { getCrown, subscribeCrown } from '../../store/crown'
import { getData, subscribe } from '../../store/store'

/** What pictures wear on this phone: Santa hats at Christmas, or the owner's own hat all year once it is won. */
export interface Decor { festive: boolean; hatId: string | null; crownId: string | null; boaterId: string | null; smellyId: string | null }

let last: Decor = { festive: false, hatId: null, crownId: null, boaterId: null, smellyId: null }
function snapshot(): Decor {
  const d = getData()
  const festive = seasonOf(today()) === 'christmas' && d.settings.festive
  const hatId = d.settings.hat && d.profile ? d.profile.id : null
  // The hat and the peg change hands in the shop, so neither is drawn before its scene has been seen.
  const { beaten, smelly, stunk, scene } = d.skunks
  const boaterId = d.settings.boater && beaten !== null && scene !== 'win' && d.profile ? d.profile.id : null
  const smellyId = (smelly > 0 || (stunk !== null && scene !== 'first' && scene !== 'again') || scene === 'win' || scene === 'winAgain') && d.profile ? d.profile.id : null
  // A paper crown is a Christmas thing: out of season, or with Christmas switched off, it is not worn.
  const crownId = festive ? getCrown()?.id ?? null : null
  // The same object until something changes, so pictures are not drawn again for nothing.
  if (festive !== last.festive || hatId !== last.hatId || crownId !== last.crownId || boaterId !== last.boaterId || smellyId !== last.smellyId)
    last = { festive, hatId, crownId, boaterId, smellyId }
  return last
}
const listen = (fn: () => void) => {
  const a = subscribe(fn), b = subscribeCrown(fn)
  return () => { a(); b() }
}
export const useDecor = (): Decor => useSyncExternalStore(listen, snapshot, snapshot)

/**
 * True unless a picture of Alex among these people wears something else in place of the bean hat on this phone: a Santa
 * hat at Christmas, a paper crown, or a hat that was won. The same test Avatar uses to take the hat off.
 * Lines about beans are only said while the bean hat is on.
 */
export function beanHatOn(people: readonly { avatar: string; id?: string }[], d: Decor = snapshot()): boolean {
  return !people.some(p => p.avatar === 'preset:alex'
    && (d.festive || (d.crownId !== null && p.id === d.crownId) || (d.hatId !== null && p.id === d.hatId) || (d.boaterId !== null && p.id === d.boaterId)))
}

/** This person came to the table smelling of skunk: the owner of this phone, or somebody whose own phone says so. */
export const smells = (p: { id?: string; smelly?: true }, d: Decor = snapshot()): boolean => p.smelly === true || (d.smellyId !== null && p.id === d.smellyId)
