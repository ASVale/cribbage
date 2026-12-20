import { BOSS_ID, FAMILY_IDS, OPPONENTS, SKUNKS_ID } from '../../ai/family'
import { lookOf } from '../kit/look'

/** Who somebody is in a game: a name and a picture that belong together. */
export interface Who { name: string; avatar: string }

/** A picture somebody made of themselves: a photo, or a face made in the app. */
export const isOwnPicture = (avatar: string) => avatar.startsWith('data:') || lookOf(avatar) !== null

const CHARACTERS: readonly string[] = [...FAMILY_IDS, BOSS_ID, SKUNKS_ID].map(id => `preset:${id}`)
/** False for a picture from before everybody was somebody: an animal, a suit or initials. Its owner is asked to choose again. */
export const isSomebody = (avatar: string) => isOwnPicture(avatar) || CHARACTERS.includes(avatar)

/** No drawing has this id, so the picture is the first letters of the name. */
const INITIALS = 'preset:initials'
/** The picture for a name typed in for somebody at the table: one of the family if it is their name, otherwise its initials. */
export function pictureFor(name: string): string {
  const id = FAMILY_IDS.find(x => OPPONENTS[x].name.toLowerCase() === name.trim().toLowerCase())
  return id ? `preset:${id}` : INITIALS
}
