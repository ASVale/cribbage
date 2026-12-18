import { BOSS_ID, FAMILY_IDS, GUEST_ID, isFamilyId, opponentOf, type FamilyId, type OpponentId } from '../../ai/family'
import type { SeatInfo } from '../../engine/types'

/**
 * What the drawn people say to each other. Plain text, so anyone can edit it.
 * This file is public along with the rest of the code: keep it kind, first names only, nothing private.
 */
export const VOICE_IDS = FAMILY_IDS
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
}

type Exchange = [opener: string, reply: string]

/**
 * Two exchanges per pair. Each game picks one.
 * Key 'a|b' in VOICE_IDS order. In the first exchange a opens and b replies; in the second b opens and a replies.
 */
export const BANTER: Record<string, [Exchange, Exchange]> = {
  'alex|rachel': [
    ['Loser makes the tea.', 'Two sugars, please.'],
    ['Are you really wearing that hat?', "It's my lucky bean hat."],
  ],
  'alex|jack': [
    ['Is there a spare card in that hair?', 'There might be a whole deck.'],
    ['I can smell beans.', "That's the smell of victory."],
  ],
  'alex|adam': [
    ['Ready to lose, Adam?', 'Thumbs up.'],
    ['Nice hat.', 'I can never tell if you mean that.'],
  ],
  'alex|simon': [
    ['Beard against beard.', 'Mine has more experience.'],
    ['I graduated for this.', "They don't teach cribbage, Simon."],
  ],
  'alex|helena': [
    ["I'll go easy on you, Helena.", "Oh, please don't. I won't."],
    ['No hats at the table, Alex.', 'The beans stay on.'],
  ],
  'alex|richard': [
    ['Best behaviour today, Richard.', "That won't save you."],
    ["What's that on your head?", 'Dinner.'],
  ],
  'rachel|jack': [
    ["I've been beating you for years.", "I've been letting you."],
    ["Smile, you're about to lose.", "I always smile. It's called winning."],
  ],
  'rachel|adam': [
    ['Cheer up, Adam!', 'This is me cheerful.'],
    ['I have already won.', 'We have not cut the cards yet.'],
  ],
  'rachel|simon': [
    ['Put the certificate away, Simon.', 'It stays on the table.'],
    ['I have a plan.', 'You always have a plan. I have the cards.'],
  ],
  'rachel|helena': [
    ['Sorry in advance, Mum.', "That's what I was going to say."],
    ['I taught you this game, remember.', 'You taught me too well.'],
  ],
  'rachel|richard': [
    ['No sulking this time, Dad.', "I don't sulk. I reflect."],
    ['Shall we play for the washing up?', "You're already wearing the gloves."],
  ],
  'jack|adam': [
    ['Battle of the curls.', 'Mine are sensible curls.'],
    ['Can you see the cards through that hair?', 'I can see yours.'],
  ],
  'jack|simon': [
    ['Want to borrow some hair?', 'Want to borrow some beard?'],
    ['Age before beauty.', 'Then you had better cut first.'],
  ],
  'jack|helena': [
    ['Who is your favourite, Mum?', 'Whoever loses nicely.'],
    ['Time for a haircut, Jack.', 'Time for a skunking, Mum.'],
  ],
  'jack|richard': [
    ["I've got a good feeling, Dad.", 'That will be the biscuits.'],
    ['You throw, I count, you lose.', 'Bold words from a man in a raglan T-shirt.'],
  ],
  'adam|simon': [
    ['Hmm.', 'Is that your whole speech?'],
    ['Any last words, Adam?', 'No.'],
  ],
  'adam|helena': [
    ["I'll try to look happy if I win.", 'I would settle for half a smile.'],
    ['Are you enjoying yourself, love?', "Enormously. Can't you tell?"],
  ],
  'adam|richard': [
    ["Thumbs up if you're nervous.", 'My thumbs are staying down.'],
    ['Count out loud so I can check it.', "I'll count slowly, Dad."],
  ],
  'simon|helena': [
    ['Did you see my certificate, Mum?', "It's on the fridge. Now deal."],
    ['Sit up straight, Simon.', "I'm sitting like a winner."],
  ],
  'simon|richard': [
    ['New glasses, Dad?', 'All the better to see your mistakes.'],
    ["I've been playing since before you were born.", 'And you still throw the fives.'],
  ],
  'helena|richard': [
    ['Same rules as always, dear?', 'Yes. You win and I grumble.'],
    ["I'll shuffle.", "I'll be watching you shuffle."],
  ],
}

/** Said by the winner on the result screen. */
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
}

/** Said by a computer opponent who lost without being skunked. */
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
}

export interface Line { seat: number; id: VoiceId; text: string }

/** Whose lines a seat speaks: a person wearing one of the faces, or the computer playing as one. */
export function voiceOf(s: SeatInfo | undefined): VoiceId | null {
  if (!s) return null
  if (s.kind === 'bot') return opponentOf(s)?.id ?? null
  if (!s.avatar.startsWith('preset:')) return null
  const id = s.avatar.slice(7)
  return id === BOSS_ID || id === GUEST_ID || isFamilyId(id) ? id : null
}

/** Same on every phone in the game, and different from one game to the next. */
export function pick(gameId: string, n: number): number {
  let h = 7
  for (let i = 0; i < gameId.length; i++) h = (Math.imul(h, 31) + gameId.charCodeAt(i)) >>> 0
  return ((h ^ (h >>> 9)) >>> 0) % n
}

const order = (id: FamilyId) => VOICE_IDS.indexOf(id)
const pairKey = (a: FamilyId, b: FamilyId) => (order(a) < order(b) ? `${a}|${b}` : `${b}|${a}`)

/**
 * What is said before the first cut: an exchange between two different people at the table (with three, one pair
 * speaks), or one line from a computer opponent who has nobody to trade lines with. Null when nobody speaks.
 */
export function openingLines(seats: SeatInfo[], gameId: string): Line[] | null {
  const here = seats.map((s, seat) => ({ seat, id: voiceOf(s) })).filter((x): x is { seat: number; id: VoiceId } => !!x.id)
  type Pair = [{ seat: number; id: FamilyId }, { seat: number; id: FamilyId }]
  const pairs = here.flatMap((a, i) => here.slice(i + 1).map(b => [a, b])).filter(([a, b]) => a.id !== b.id && isFamilyId(a.id) && isFamilyId(b.id)) as Pair[]
  if (!pairs.length) {
    const alone = here.find(x => opponentOf(seats[x.seat]))
    return alone ? [{ ...alone, text: HELLO_LINES[alone.id][pick(gameId, 2)] }] : null
  }
  const turn = pick(gameId, pairs.length * 2)
  const [p, q] = pairs[turn >> 1]
  const [first, second] = order(p.id) < order(q.id) ? [p, q] : [q, p]
  const which = turn & 1
  const [opener, reply] = BANTER[pairKey(p.id, q.id)][which]
  const [a, b] = which === 0 ? [first, second] : [second, first]
  return [{ ...a, text: opener }, { ...b, text: reply }]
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
 * The winner's line, then one from a skunked player or from a computer opponent who lost.
 * People only speak when at least two of them are playing each other; a computer opponent always does.
 */
export function closingLines(seats: SeatInfo[], winner: number, skunked: number[], gameId: string): Line[] {
  const voices = seats.map(voiceOf)
  const table = voices.filter(Boolean).length >= 2
  const speaks = (s: number) => !!voices[s] && (table || !!opponentOf(seats[s]))
  const out: Line[] = []
  if (speaks(winner)) out.push({ seat: winner, id: voices[winner]!, text: WIN_LINES[voices[winner]!][pick(gameId, 2)] })
  const stung = skunked.find(speaks)
  if (stung !== undefined) out.push({ seat: stung, id: voices[stung]!, text: SKUNKED_LINES[voices[stung]!] })
  else {
    const beaten = seats.findIndex((s, i) => i !== winner && !!opponentOf(s))
    if (beaten >= 0) out.push({ seat: beaten, id: voices[beaten]!, text: LOST_LINES[voices[beaten]!] })
  }
  return out
}
