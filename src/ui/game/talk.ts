import { opponentOf } from '../../ai/family'
import type { GameView, SeatInfo } from '../../engine/types'
import { spoken, type Moment } from './Moments'
import { TRIO_ENDS, TRIOS } from './trios'
import {
  CAST, DOUBLE_SKUNKED_LINES, HELLO_LINES, isCast, LOST_LINES, pick, SKUNKED_LINES, voiceOf, WIN_DOUBLE_LINES, WIN_LINES, WIN_SKUNK_LINES,
  type CastId, type Line, type VoiceId,
} from './voices'

/**
 * What the drawn people say to each other before and after a game: every pair has its own lines, and so has every
 * three (trios.ts). Plain text, so anyone can edit it.
 * This file is public along with the rest of the code: keep it kind, first names only, nothing private.
 * Only the game screen uses it, so it stays out of what the home screen has to load.
 */

type Exchange = [opener: string, reply: string]

/**
 * Before a game for two. Two exchanges per pair, and no line is shared between pairs. Each game picks one.
 * Key 'a|b' in CAST order. In the first exchange a opens and b replies; in the second b opens and a replies.
 * A game for three has its own lines for every three: see trios.ts.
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
  'alex|themuggins': [
    ['Touch my points and the hat comes off.', "I'd rather have the points than the hat."],
    ['Miss one. Just one. For me.', "I count beans all day. I don't miss."],
  ],
  'rachel|themuggins': [
    ["I've planned for you.", 'Plans have gaps. I live in the gaps.'],
    ['Count quickly, Rachel. Too quickly.', 'I count twice. You get nothing.'],
  ],
  'jack|themuggins': [
    ["You can't steal what I don't miss.", 'You will miss. The quick ones do.'],
    ['Rushing again, Jack? Lovely.', "Fast isn't careless. Watch."],
  ],
  'adam|themuggins': [
    ['You get nothing from me.', 'Not even a smile?'],
    ['Blink and that point is mine.', "I don't blink."],
  ],
  'simon|themuggins': [
    ['Stealing is not in the rules.', 'Read them again. I am a rule.'],
    ['Did they teach you counting, graduate?', 'With distinction. Bad luck.'],
  ],
  'helena|themuggins': [
    ['Were you brought up to take things?', 'Only what people leave lying about.'],
    ['Leave a point out for me, dear.', "I'll leave you a biscuit. Not a point."],
  ],
  'richard|themuggins': [
    ['Nobody takes points at my table.', 'Then nobody had better miss any.'],
    ['Glasses on, Richard? Shame.', 'Clean ones. I see every point.'],
  ],
}

/**
 * After a game for two that nobody was skunked in. Key as in BANTER, and again no line is shared between pairs.
 * First exchange: a won, a speaks and b answers. Second: b won, b speaks and a answers.
 */
export const AFTER: Record<string, [Exchange, Exchange]> = {
  'alex|rachel': [['Kettle on, Rachel. I won.', 'You get a teabag and no biscuit.'], ['Milk, two sugars, and well done me.', 'Coming up. The hat is sulking.']],
  'alex|jack': [['Beans one, curls nil.', 'Best of three. Best of five.'], ['The curls were too quick for you.', 'The hat demands a rematch.']],
  'alex|adam': [['Thumbs up for the winner, Adam?', 'One thumb. Briefly.'], ['I won. This is my delighted face.', 'It is the same face, Adam.']],
  'alex|simon': [['No certificate for second place, Simon.', 'I shall print my own.'], ['Another distinction for the wall.', 'I want my paper marked again.']],
  'alex|helena': [['Sorry, Helena. The beans insisted.', 'I shall remember this at dinner.'], ['Bad luck, Alex. Lovely hat, though.', 'It was lovelier when it was winning.']],
  'alex|richard': [['Good game, Richard. Shall I keep score now?', 'Certainly not.'], ['And that is how you count, Alex.', 'I was counting. Mostly beans.']],
  'alex|themuggins': [['Not one point for you. Off you go.', 'The hat will slip one day.'], ['Your points taste of beans. Lovely.', 'I want them back.']],
  'rachel|jack': [['Years of practice, Jack. Years.', 'I let you. Again.'], ['Did that go to plan, Rachel?', 'The plan has a second game in it.']],
  'rachel|adam': [['I won! You can smile for me, Adam.', 'I am. Look closely.'], ['I won. Do not make a fuss.', 'I am making a small fuss.']],
  'rachel|simon': [['Where is your certificate now?', 'Still on the table. Still mine.'], ['Shall I sign your scorecard?', 'I do not want your autograph, Simon.']],
  'rachel|helena': [['I did say sorry in advance, Mum.', 'So you did. Put the kettle on.'], ['There, there, darling.', 'Do not there-there me. Again!']],
  'rachel|richard': [['Gloves are on the side, Dad.', 'I shall wash up with dignity.'], ['Your old dad still has it.', 'Enjoy it. It will not last.']],
  'rachel|themuggins': [['Nothing for you. I checked twice.', 'How dull you are.'], ['Your plan had a hole. I fell in it.', 'I am writing a better plan.']],
  'jack|adam': [['My curls are the winning kind.', 'They are the loud kind.'], ['Sensible curls. Sensible win.', 'Sensible is another word for boring.']],
  'jack|simon': [['Beauty before age after all.', 'Enjoy it while you are young.'], ['That is what studying gets you.', 'It gets you a beard, mostly.']],
  'jack|helena': [['So I am the favourite now, Mum?', 'Favourites do the drying up.'], ['Now will you get that haircut?', 'That was not the bet, Mum.']],
  'jack|richard': [['Told you I had a good feeling, Dad.', 'Do not let it go to your hair.'], ['Slow and steady, Jack.', 'Slow, anyway.']],
  'jack|themuggins': [['Too quick for you, thief.', 'Quick today. Careless tomorrow.'], ['You rushed. I thank you.', 'I was not rushing. I was flowing.']],
  'adam|simon': [['I won.', 'Is that the whole speech again?'], ['Anything to say, Adam?', 'Well played. That is all you get.']],
  'adam|helena': [['I won. See, I am beaming.', 'Radiant, love.'], ['Never mind, love. Cup of tea?', 'Yes. Thank you. I am fine.']],
  'adam|richard': [['I counted slowly, Dad. It added up.', 'I shall be checking the board.'], ['Thumbs down for you today.', 'Noted.']],
  'adam|themuggins': [['You got nothing.', 'Not even a frown. Remarkable.'], ['I took the lot. Say something!', 'Well. That happened.']],
  'simon|helena': [['One more for the fridge, Mum?', 'There is no room left, dear.'], ['Chin up, Simon.', 'My chin is up. My score is not.']],
  'simon|richard': [['You threw the fives again, Dad.', 'I was being generous.'], ['They do not teach that at university.', 'They should. I would have passed.']],
  'simon|themuggins': [['By the book. You get nothing.', 'I shall read it for loopholes.'], ['Clever people miss the most.', 'That is not in any study I have read.']],
  'helena|richard': [['Same as always, dear.', 'I am grumbling already.'], ['I won! Did you see that, Helena?', 'I did, dear. I let you.']],
  'helena|themuggins': [['Off you go now. Mind the step.', 'Beaten by good manners. The shame.'], ['So kind of you to leave me those.', 'You are welcome. It will not happen twice.']],
  'richard|themuggins': [['Not a single point went missing.', 'I checked. He is right. Sadly.'], ['You missed one, Richard. Then another.', 'My glasses were steamed up.']],
}

const order = (id: CastId) => CAST.indexOf(id)
const pairKey = (a: CastId, b: CastId) => (order(a) < order(b) ? `${a}|${b}` : `${b}|${a}`)

interface Seated { seat: number; id: VoiceId }
interface CastSeat { seat: number; id: CastId }
const seated = (seats: SeatInfo[]): Seated[] => seats.map((s, seat) => ({ seat, id: voiceOf(s) })).filter((x): x is Seated => !!x.id)
const castOf = (here: Seated[]) => here.filter((x): x is CastSeat => isCast(x.id))
/** Three different people at a table for three: they have lines of their own, and all three speak. */
const trioOf = (seats: SeatInfo[], cast: CastSeat[]) =>
  seats.length === 3 && cast.length === 3 && new Set(cast.map(x => x.id)).size === 3 ? [...cast].sort((a, b) => order(a.id) - order(b.id)) : null

/**
 * What is said before the first cut. Three of the people at a table for three all speak, with the lines of that three.
 * Otherwise two different people at the table trade the lines of that pair, or a computer opponent with nobody to
 * trade lines with says one line. Null when nobody speaks.
 */
export function openingLines(seats: SeatInfo[], gameId: string): Line[] | null {
  const here = seated(seats)
  const cast = castOf(here)
  const trio = trioOf(seats, cast)
  if (trio) return TRIOS[trio.map(x => x.id).join('|')].map(([who, text]) => ({ ...trio.find(x => x.id === who)!, text }))
  const pairs = cast.flatMap((a, i) => cast.slice(i + 1).map(b => [a, b] as const)).filter(([a, b]) => a.id !== b.id)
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

/**
 * What is said on the result screen, the winner first. `skunks` is how badly each seat was skunked: 0, 1, or 2 for a
 * double skunk.
 * - Nobody skunked: three of the people who played as three have a conversation of their own for each winner
 *   (TRIO_ENDS); two of them have one for each winner (AFTER).
 * - Somebody skunked: the winner says so by name, and each of the others answers for themselves: skunked, skunked
 *   twice over, or simply beaten.
 * - People only speak when at least two of them are playing each other; a computer opponent always does.
 */
export function closingLines(seats: SeatInfo[], winner: number, skunks: number[], gameId: string): Line[] {
  const here = seated(seats)
  const cast = castOf(here)
  const won = cast.find(x => x.seat === winner)
  const rivals = won ? cast.filter(x => x.id !== won.id) : []
  const level = (s: number) => (s === winner ? 0 : Math.min(2, Math.max(0, skunks[s] ?? 0)))
  const worst = Math.max(0, ...seats.map((_, s) => level(s)))

  if (won && rivals.length && !worst) {
    const trio = trioOf(seats, cast)
    if (trio) return TRIO_ENDS[trio.map(x => x.id).join('|')][trio.indexOf(won)].map(([who, text]) => ({ ...trio.find(x => x.id === who)!, text }))
    const lost = rivals[0]
    const [boast, answer] = AFTER[pairKey(won.id, lost.id)][order(won.id) < order(lost.id) ? 0 : 1]
    return [{ ...won, text: boast }, { ...lost, text: answer }]
  }

  const voices = seats.map(voiceOf)
  const table = here.length >= 2
  const speaks = (s: number) => !!voices[s] && (table || !!opponentOf(seats[s]))
  const fallen = (s: number): Line => ({ seat: s, id: voices[s]!, text: [LOST_LINES, SKUNKED_LINES, DOUBLE_SKUNKED_LINES][level(s)][voices[s]!] })
  const out: Line[] = []
  if (speaks(winner)) {
    const id = voices[winner]!
    const victim = seats.findIndex((_, s) => worst > 0 && level(s) === worst)
    const text = worst ? (worst === 2 ? WIN_DOUBLE_LINES : WIN_SKUNK_LINES)[id].replace('{name}', seats[victim].name) : WIN_LINES[id][pick(gameId, 2)]
    out.push({ seat: winner, id, text })
  }
  // People who know each other all answer. Otherwise one answer: from whoever was skunked, or from a computer opponent who lost.
  if (won && rivals.length) return [...out, ...rivals.map(x => fallen(x.seat))]
  const stung = seats.findIndex((_, s) => level(s) > 0 && speaks(s))
  if (stung >= 0) out.push(fallen(stung))
  else {
    const beaten = seats.findIndex((s, i) => i !== winner && !!opponentOf(s))
    if (beaten >= 0) out.push({ seat: beaten, id: voices[beaten]!, text: LOST_LINES[voices[beaten]!] })
  }
  return out
}

/**
 * The words before the first cut: the drawn people at the table trading lines (all three of them in a game for three),
 * or a computer opponent greeting the player. Everybody at the table is on the screen, so nobody opens a game for three
 * and finds themselves left out of it: those who speak come first, in the order they speak, and anyone without lines
 * of their own (another picture, a photo) stands there without one.
 */
export function versusMoment(view: GameView, mySeats: number[]): Moment | null {
  const said = openingLines(view.seats, view.id)
  if (!said) return null
  const lines = said.map(l => spoken(l, view.seats, mySeats))
  const from = lines[0].seat
  for (let k = 1; k < view.seats.length; k++) {
    const seat = (from + k) % view.seats.length
    if (!lines.some(l => l.seat === seat)) lines.push({ seat, id: lines[0].id, text: '', profile: view.seats[seat], aloud: false })
  }
  return { kind: 'versus', lines }
}
