import { useSyncExternalStore } from 'react'
import { seasonOf, today } from '../../store/season'
import { getCrown, subscribeCrown } from '../../store/crown'
import { getData, subscribe } from '../../store/store'

/** What pictures wear on this phone: Santa hats at Christmas, or the owner's own hat all year once it is won. */
export interface Decor { festive: boolean; hatId: string | null; crownId: string | null }

let last: Decor = { festive: false, hatId: null, crownId: null }
function snapshot(): Decor {
  const d = getData()
  const festive = seasonOf(today()) === 'christmas' && d.settings.festive
  const hatId = d.settings.hat && d.profile ? d.profile.id : null
  // A paper crown is a Christmas thing: out of season, or with Christmas switched off, it is not worn.
  const crownId = festive ? getCrown()?.id ?? null : null
  // The same object until something changes, so pictures are not drawn again for nothing.
  if (festive !== last.festive || hatId !== last.hatId || crownId !== last.crownId) last = { festive, hatId, crownId }
  return last
}
const listen = (fn: () => void) => {
  const a = subscribe(fn), b = subscribeCrown(fn)
  return () => { a(); b() }
}
export const useDecor = (): Decor => useSyncExternalStore(listen, snapshot, snapshot)

/**
 * True unless a picture of Alex among these people wears something else in place of the bean hat on this phone: a Santa
 * hat at Christmas, a paper crown, or the hat won from Father Christmas. The same test Avatar uses to take the hat off.
 * Lines about beans are only said while the bean hat is on.
 */
export function beanHatOn(people: readonly { avatar: string; id?: string }[], d: Decor = snapshot()): boolean {
  return !people.some(p => p.avatar === 'preset:alex'
    && (d.festive || (d.crownId !== null && p.id === d.crownId) || (d.hatId !== null && p.id === d.hatId)))
}
