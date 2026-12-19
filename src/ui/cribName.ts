import { getData, useAppData } from '../store/store'

export type CribName = 'crib' | 'box'

const WORDS: Record<string, string> = { crib: 'box', Crib: 'Box', CRIB: 'BOX', cribs: 'boxes', Cribs: 'Boxes', CRIBS: 'BOXES' }

/** Shows the crib as the box when this phone prefers that. Whole words only: "cribbage" is left alone. */
export function renameCrib(text: string, name: CribName): string {
  if (name !== 'box') return text
  return text.replace(/\b(?:crib|Crib|CRIB|cribs|Cribs|CRIBS)\b/g, w => WORDS[w])
}

/** For components: the text with this phone's word for the crib. */
export function useCribName(): (text: string) => string {
  const name = useAppData().settings.cribName
  return text => renameCrib(text, name)
}

/** For code outside components. */
export const cribNamed = (text: string): string => renameCrib(text, getData().settings.cribName)
