import { BOSS_ID, FAMILY_IDS, isOpponentId, opponentOf, SKUNKS_ID, type OpponentId } from '../../ai/family'
import type { SeatInfo } from '../../engine/types'

/**
 * Who the drawn people are and what each of them says to anybody. Plain text, so anyone can edit it.
 * What they say to each other, pair by pair and three by three, is in talk.ts and trios.ts: those load with a game,
 * and this file loads with the home screen, so keep it small.
 * This file is public along with the rest of the code: keep it kind, first names only, nothing private.
 */
export const VOICE_IDS = FAMILY_IDS
/** Everyone with lines for whoever they sit down with: the family, The Muggins, and Cam and Bert, who speak as one. */
export const CAST = [...FAMILY_IDS, BOSS_ID, SKUNKS_ID] as const
/** Those with lines of their own for every three. At a table with Cam and Bert two people trade the lines of that pair. */
export const TRIO_CAST: readonly string[] = [...FAMILY_IDS, BOSS_ID]
export type CastId = (typeof CAST)[number]
export const isCast = (id: string): id is CastId => (CAST as readonly string[]).includes(id)
/** Everyone who can speak: the drawn people, and the one who turns up once they have all been beaten. */
export type VoiceId = OpponentId

/** How the phone's own voice reads each person: 1 is normal. */
export const VOICE_STYLE: Record<VoiceId, { pitch: number; rate: number }> = {
  alex: { pitch: 0.95, rate: 1.08 },
  rachel: { pitch: 1.35, rate: 1.08 },
  jack: { pitch: 1.1, rate: 1.16 },
  adam: { pitch: 0.75, rate: 0.9 },
  simon: { pitch: 0.85, rate: 1.02 },
  helena: { pitch: 1.2, rate: 0.95 },
  richard: { pitch: 0.65, rate: 0.95 },
  themuggins: { pitch: 1.4, rate: 1.1 },
  santa: { pitch: 0.6, rate: 0.9 },
  camandbert: { pitch: 0.9, rate: 1 },
}

/** Said by the winner on the result screen, when there are no lines for the people at the table (see AFTER). */
export const WIN_LINES: Record<VoiceId, [string, string]> = {
  alex: ['Full of beans!', 'The hat does it again.'],
  rachel: ["And that's how it's done.", 'Photo! I want a photo of the board.'],
  jack: ['Curls win games.', 'Too easy. Again?'],
  adam: ["I'm thrilled. Honestly.", 'Thumbs up for me.'],
  simon: ['Graduated with honours.', 'Frame that one.'],
  helena: ['Well, that was lovely.', 'Never in doubt, dear.'],
  richard: ["Experience, that's all it is.", "And that's why I keep count."],
  themuggins: ['Finders keepers.', 'Every point counts. Mostly mine.'],
  santa: ['Ho ho ho! Better luck next year.', 'I do this every Christmas.'],
  camandbert: ['Nine generations. Still got it.', 'Hard cheese.'],
}

/** Said by a computer opponent before the first cut, when nobody at the table has an exchange with them. */
export const HELLO_LINES: Record<VoiceId, [string, string]> = {
  alex: ["Hat's on. Let's play.", "I'm feeling full of beans."],
  rachel: ["I've already planned how I win.", 'Ready? I am.'],
  jack: ["Quick game? I've got places to be.", "Deal. I'm feeling lucky."],
  adam: ["Let's get this over with.", "Good luck. You'll need some."],
  simon: ['By the book, then.', "I've studied for this."],
  helena: ['Shall we, dear?', 'Play nicely, now.'],
  richard: ["I'll keep count. You keep up.", 'Pay attention. You might learn something.'],
  themuggins: ['Miss a point. Go on. I dare you.', 'You beat the family. I only want your points.'],
  santa: ['Ho ho ho! One quick game, then I must fly.', 'I know who has been counting properly.'],
  camandbert: ['Evening. Cam. And Bert.', 'Two heads, one hand. Your cut.'],
}

/** Said by somebody who lost without being skunked, in a game where somebody else was, and by a computer opponent who lost. */
export const LOST_LINES: Record<VoiceId, string> = {
  alex: 'The hat needs a wash. Again?',
  rachel: "That wasn't in the plan.",
  jack: "I wasn't even trying.",
  adam: 'Well played. I suppose.',
  simon: "That's not in the book.",
  helena: 'Well done, dear.',
  richard: "Beginner's luck.",
  themuggins: 'You counted every one. No fun at all.',
  santa: 'Well played. You are on the nice list.',
  camandbert: 'And we had the crackers out and everything.',
}

/** Said by a skunked player. */
export const SKUNKED_LINES: Record<VoiceId, string> = {
  alex: "We don't speak of this again.",
  rachel: 'I demand a recount.',
  jack: "What's that smell?",
  adam: 'This is fine.',
  simon: 'They can take the certificate back.',
  helena: 'Somebody open a window.',
  richard: 'I was testing you.',
  themuggins: 'Robbed! Me! The cheek of it.',
  santa: 'Not a word of this to the reindeer.',
  camandbert: 'Skunked? That is our job.',
}

/** Said by a player who was skunked twice over. */
export const DOUBLE_SKUNKED_LINES: Record<VoiceId, string> = {
  alex: 'I am taking the hat off. Out of respect.',
  rachel: 'Delete the photo. Delete all the photos.',
  jack: 'Two skunks? I thought they came one at a time.',
  adam: 'Twice the skunk. Same face.',
  simon: 'I am handing the certificate back myself.',
  helena: 'I shall need a bigger window.',
  richard: 'Nobody saw that. Nobody.',
  themuggins: 'Twice robbed. I shall be writing to someone.',
  santa: 'Straight to the naughty list with me.',
  camandbert: 'A double skunk. That is just us, that is.',
}

/** Said by the winner of a game somebody was skunked in. {name} is the player who was skunked. */
export const WIN_SKUNK_LINES: Record<VoiceId, string> = {
  alex: 'Skunked, {name}! The hat smelt it coming.',
  rachel: 'A skunk, {name}! I am framing the board.',
  jack: 'Skunked you, {name}. Did you blink?',
  adam: 'That was a skunk, {name}. I am ecstatic.',
  simon: 'A skunk, {name}. That goes in my thesis.',
  helena: 'Oh dear, {name}. Was that a skunk?',
  richard: 'A skunk, {name}. Count it and weep.',
  themuggins: 'A skunk, {name}! You did half my job for me.',
  santa: 'Ho ho ho! A skunk for {name} this year.',
  camandbert: 'A skunk, {name}. We smelt that from here.',
}

/** Said by the winner of a game somebody was skunked twice over in. */
export const WIN_DOUBLE_LINES: Record<VoiceId, string> = {
  alex: 'A double skunk, {name}! Beans all round.',
  rachel: 'Double skunk! Nobody move. Photo, {name}.',
  jack: 'Double skunk, {name}! I barely sat down.',
  adam: 'Double skunk, {name}. I may actually smile.',
  simon: 'A double skunk, {name}. With full honours.',
  helena: 'A double skunk, {name}? I am so sorry, dear.',
  richard: 'A double skunk, {name}. In all my years.',
  themuggins: 'Double skunk, {name}! I did not need to steal.',
  santa: 'A double skunk, {name}! Coal, I am afraid.',
  camandbert: 'A double skunk, {name}. Fetch the peg, Bert.',
}

/** Said by an opponent when someone else counts 20 or more. */
export const BIG_HAND_LINES: Record<VoiceId, string> = {
  alex: 'Who shuffled these?',
  rachel: 'Oh, come on!',
  jack: 'Right. Check their sleeves.',
  adam: 'Wonderful. So pleased for you.',
  simon: 'Count that again.',
  helena: "Well, aren't you clever.",
  richard: 'In my day we called that luck.',
  themuggins: 'All that, and none left for me?',
  santa: 'Somebody has been very good this year.',
  camandbert: 'Now that is a well kept hand.',
}

export interface Line { seat: number; id: VoiceId; text: string }

/** Whose lines a seat speaks: a person wearing one of the faces, or the computer playing as one. */
export function voiceOf(s: SeatInfo | undefined): VoiceId | null {
  if (!s) return null
  if (s.kind === 'bot') return opponentOf(s)?.id ?? null
  if (!s.avatar.startsWith('preset:')) return null
  const id = s.avatar.slice(7)
  return isOpponentId(id) ? id : null
}

/** Same on every phone in the game, and different from one game to the next. */
export function pick(gameId: string, n: number): number {
  let h = 7
  for (let i = 0; i < gameId.length; i++) h = (Math.imul(h, 31) + gameId.charCodeAt(i)) >>> 0
  return ((h ^ (h >>> 9)) >>> 0) % n
}

/** Someone other than `seat` reacting to a big hand: one person to another, or a computer opponent to anybody. */
export function bigHandLine(seats: SeatInfo[], seat: number): Line | null {
  for (let k = 1; k < seats.length; k++) {
    const s = (seat + k) % seats.length
    const id = voiceOf(seats[s])
    if (id && (voiceOf(seats[seat]) || opponentOf(seats[s]))) return { seat: s, id, text: BIG_HAND_LINES[id] }
  }
  return null
}

/**
 * Lines about beans belong to Alex's bean hat. While his picture wears something else (a Santa hat at Christmas, a
 * paper crown), the line on the right is said instead. These are the general lines; the ones people say to each other
 * are in talk.ts.
 */
export const NO_BEANS: Record<string, string> = {
  'Full of beans!': 'That one felt good!',
  "I'm feeling full of beans.": "I'm feeling lucky today.",
  'A double skunk, {name}! Beans all round.': 'A double skunk, {name}! Tea all round.',
}
/** A general line as it is said: as written while the bean hat is on (`beans`), otherwise its line without beans. */
export const sayable = (text: string, beans: boolean) => (beans ? text : NO_BEANS[text] ?? text)
