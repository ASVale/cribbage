/**
 * A face put together from parts, kept as a short code inside the avatar text: 'preset:me1-' and one character per part.
 * Every phone draws it from the code, so no picture is sent. Versions that do not know the code show initials.
 * Only ever add choices at the end of a list: saved and sent codes hold positions.
 */
export interface Look {
  skin: number; hair: number; hairColour: number; beard: number; glasses: number; frame: number
  mouth: number; top: number; topColour: number; bg: number; extra: number
}

export const SKINS: { label: string; skin: string; shade: string; line: string; blush: string; lip: string }[] = [
  { label: 'Very fair', skin: '#fbdcc8', shade: '#ebbfa6', line: '#d39c80', blush: '#ee8f84', lip: '#b0524a' },
  { label: 'Fair', skin: '#f3c6a8', shade: '#e0a88a', line: '#c98a6b', blush: '#e2806f', lip: '#a8483f' },
  { label: 'Light tan', skin: '#e8b48c', shade: '#d1966d', line: '#b47a53', blush: '#d9705a', lip: '#9c4036' },
  { label: 'Tan', skin: '#d59b6c', shade: '#bb7f51', line: '#9a643c', blush: '#c55f45', lip: '#8d372d' },
  { label: 'Brown', skin: '#b87a4e', shade: '#9c6239', line: '#7c4a28', blush: '#a94c34', lip: '#78291f' },
  { label: 'Dark brown', skin: '#8f5a38', shade: '#754526', line: '#57311a', blush: '#8f3d2b', lip: '#541a15' },
  { label: 'Very dark', skin: '#643d28', shade: '#4f2d1c', line: '#371d11', blush: '#7a3226', lip: '#35100c' },
]

/** base: main colour. dark: strands, brows and hair behind the head. */
export const HAIRS: { label: string; base: string; dark: string; brow: string }[] = [
  { label: 'Black', base: '#26211f', dark: '#473d38', brow: '#1d1918' },
  { label: 'Dark brown', base: '#46311f', dark: '#2f2014', brow: '#37261a' },
  { label: 'Brown', base: '#75512f', dark: '#54381f', brow: '#54381f' },
  { label: 'Light brown', base: '#a17a4c', dark: '#7d5a33', brow: '#745330' },
  { label: 'Auburn', base: '#8c3f22', dark: '#662a14', brow: '#662a14' },
  { label: 'Ginger', base: '#d07a36', dark: '#a85a20', brow: '#a35a26' },
  { label: 'Dark blonde', base: '#c9a15c', dark: '#a37d3f', brow: '#8d6a3c' },
  { label: 'Blonde', base: '#ecca80', dark: '#c9a253', brow: '#a9834a' },
  { label: 'Grey', base: '#9b9894', dark: '#76736f', brow: '#6d6a66' },
  { label: 'White', base: '#ece8df', dark: '#c5beb0', brow: '#a8a196' },
  { label: 'Pink', base: '#ef7fb0', dark: '#c45487', brow: '#8e3f64' },
  { label: 'Blue', base: '#4b8fe0', dark: '#2f68ad', brow: '#274f80' },
]

export const CLOTHES: { label: string; base: string; edge: string }[] = [
  { label: 'White', base: '#f6f2ea', edge: '#d8d1c4' },
  { label: 'Black', base: '#26262a', edge: '#48474f' },
  { label: 'Grey', base: '#8b8d94', edge: '#6b6d74' },
  { label: 'Navy', base: '#25385c', edge: '#3c547f' },
  { label: 'Blue', base: '#2f72d0', edge: '#2259a8' },
  { label: 'Light blue', base: '#9cc3e6', edge: '#779fc4' },
  { label: 'Teal', base: '#2f7f92', edge: '#216070' },
  { label: 'Green', base: '#4a8a4f', edge: '#376b3c' },
  { label: 'Yellow', base: '#efc04a', edge: '#c99a2a' },
  { label: 'Orange', base: '#dd7a35', edge: '#b25c1f' },
  { label: 'Red', base: '#c9382f', edge: '#9c2721' },
  { label: 'Pink', base: '#e99ab4', edge: '#c77692' },
  { label: 'Purple', base: '#7d55a8', edge: '#603e85' },
  { label: 'Brown', base: '#7a5638', edge: '#5d3f27' },
]

export const FRAMES: { label: string; colour: string }[] = [
  { label: 'Black', colour: '#1d1b19' }, { label: 'Brown', colour: '#6e4526' }, { label: 'Blue', colour: '#1f3a6e' },
  { label: 'Silver', colour: '#dfe4ea' }, { label: 'Gold', colour: '#d9a441' }, { label: 'Red', colour: '#b3302a' },
]

export const BACKGROUNDS: { label: string; colour: string }[] = [
  { label: 'Slate', colour: '#3d5a73' }, { label: 'Green', colour: '#2f5d43' }, { label: 'Plum', colour: '#6b3a4a' },
  { label: 'Purple', colour: '#4b2f5e' }, { label: 'Navy', colour: '#1f3f5c' }, { label: 'Red', colour: '#7d2b27' },
  { label: 'Amber', colour: '#8a5a1a' }, { label: 'Teal', colour: '#1f6663' }, { label: 'Sky', colour: '#5b9bc9' }, { label: 'Sand', colour: '#b79b6c' },
]

export const HAIR_STYLES = ['None', 'Shaved', 'Short', 'Side parting', 'Swept up', 'Fringe', 'Short curls', 'Big curls', 'Receding',
  'Bob', 'Long', 'Long with fringe', 'Long curls', 'Tied back', 'Bun', 'Afro', 'Headscarf', 'Cap'] as const
export const BEARDS = ['None', 'Stubble', 'Moustache', 'Goatee', 'Short beard', 'Full beard'] as const
export const GLASSES = ['None', 'Square', 'Round', 'Half rims', 'Sunglasses'] as const
export const MOUTHS = ['Smile', 'Grin', 'Half smile', 'Straight'] as const
export const TOPS = ['Crew neck', 'Collar', 'V-neck', 'Round neck', 'Hoodie'] as const
export const EXTRAS = ['None', 'Earrings', 'Freckles'] as const

const FIELDS: [keyof Look, number][] = [
  ['skin', SKINS.length], ['hair', HAIR_STYLES.length], ['hairColour', HAIRS.length], ['beard', BEARDS.length],
  ['glasses', GLASSES.length], ['frame', FRAMES.length], ['mouth', MOUTHS.length], ['top', TOPS.length],
  ['topColour', CLOTHES.length], ['bg', BACKGROUNDS.length], ['extra', EXTRAS.length],
]
const PREFIX = 'me1-'

export const DEFAULT_LOOK: Look = {
  skin: 1, hair: 2, hairColour: 2, beard: 0, glasses: 0, frame: 0, mouth: 0, top: 0, topColour: 4, bg: 0, extra: 0,
}

export const lookAvatar = (l: Look) => `preset:${PREFIX}${FIELDS.map(([k]) => l[k].toString(36)).join('')}`

/** Reads the part after 'preset:'. Anything not exactly right, from any phone, gives null. */
export function readLook(id: string): Look | null {
  if (!id.startsWith(PREFIX) || id.length !== PREFIX.length + FIELDS.length) return null
  const out = { ...DEFAULT_LOOK }
  for (const [i, [k, n]] of FIELDS.entries()) {
    const c = id[PREFIX.length + i]
    const v = /[0-9a-z]/.test(c) ? parseInt(c, 36) : NaN
    if (!(v < n)) return null
    out[k] = v
  }
  return out
}

export const lookOf = (avatar: string) => (avatar.startsWith('preset:') ? readLook(avatar.slice(7)) : null)
