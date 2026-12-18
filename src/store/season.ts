/** What time of year it is, by this phone's own date. Nothing here is sent anywhere. */
export type Season = 'christmas'

const KEY = 'cribbage.clock'

function kept(): Date | null {
  try {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localStorage.getItem(KEY) ?? '')
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null
  } catch {
    return null
  }
}
let fixed: Date | null = kept()

/**
 * Today. A date kept under `cribbage.clock` ('YYYY-MM-DD') stands in for it: the tests use that to stay the same all
 * year, and it lets a season be tried early. Only what depends on the season reads this; game times use the real clock.
 */
export const today = (): Date => fixed ?? new Date()
/** For tests: pin today, or pass null to use the real date again. */
export const setClock = (d: Date | null) => { fixed = d }

/** Christmas runs from 1 December to 5 January. */
export const seasonOf = (d: Date): Season | null =>
  d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 5) ? 'christmas' : null
/** The year a Christmas belongs to: the year of its December. */
export const seasonYear = (d: Date): number => (d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear())

/** 1 to 12 from Christmas Day to 5 January, otherwise 0. */
export function twelfthDay(d: Date): number {
  if (d.getMonth() === 11 && d.getDate() >= 25) return d.getDate() - 24
  if (d.getMonth() === 0 && d.getDate() <= 5) return d.getDate() + 7
  return 0
}
/** Local midnight at the start of one of the twelve days (1 = 25 December) of the Christmas of `year`. */
export const twelfthStart = (year: number, day: number): Date => new Date(year, 11, 24 + day)
