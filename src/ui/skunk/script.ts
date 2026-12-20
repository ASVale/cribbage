import type { SkunkProgress } from '../../store/types'
import { numberWord } from '../game/speech'

/**
 * What is said in Cam and Bert's shop. Plain text, so anyone can edit it. The player speaks through a peg until it comes
 * off. This file is public along with the rest of the code: keep it kind.
 */
export type Who = 'cam' | 'bert' | 'you'
/** What happens as a line is said: a mark put on the stage, or with a minus taken off it. A number waits that long first. */
export type Cue = string | [mark: string, ms: number]
export type Say = [who: Who, text: string, ...cues: Cue[]]
/** The player picks one of two replies, and each gets its own answer. */
export interface Ask { ask: [reply: string, then: Say[]][] }
export type Beat = Say | Ask
export type SceneName = NonNullable<SkunkProgress['scene']>

const PEG_ON: Cue = ['pegged', 450]
const PEG_OFF: Cue[] = [['off', 500], ['-sick', 500], ['-reek', 500], ['clean', 500]]
const word = (k: number) => (k === 0 ? 'nought' : numberWord(k))
const Word = (k: number) => { const w = word(k); return w[0].toUpperCase() + w.slice(1) }

/** The first time. `score` is what the player got. */
export const first = (score: number): Beat[] => [
  ['cam', 'Evening. Cam.', 'in-cam'], ['bert', 'And Bert. Cheesemongers.', 'in-bert'],
  ['cam', 'Nine generations in cheese.'], ['bert', 'Ten, if you count Grandad twice.'], ['cam', 'Nobody counts Grandad twice, Bert.'],
  ['bert', 'We were two streets away when we smelt it.'], ['cam', "I said, that's the Stilton gone."], ['bert', 'I said, the Stilton never smelt like that.'],
  ['cam', 'So we followed it. And here you are.', 'in-me'], ['you', 'Me?', 'reek', 'sick'],
  ['bert', `${Word(score)}.`, 'has-slate'], ['cam', `${Word(score)}. Out of a hundred and twenty-one.`],
  { ask: [
    ['It was the cards.', [['bert', "It's always the cards."], ['cam', 'Funny how the cards never smell.']]],
    ['I was only just short.', [['cam', `${Word(61 - score)} more and we'd have stayed at home.`], ['bert', 'I had a bath running.']]],
  ] },
  ['cam', "Under sixty-one, that's a double skunk."], ['bert', "That's why there's two of us."],
  ['bert', 'Hold still. Peg for your nose.', PEG_ON], ['you', 'Thag you.'], ['bert', 'Brings out your eyes.'],
  ['cam', "You can't go out smelling like that. You'd turn the milk."],
  { ask: [
    ['Cad I go hobe?', [['cam', 'No.'], ['bert', 'Sorry. No.']]],
    ['What do you wad?', [['cam', 'A proper game of crib.'], ['bert', "Nobody will play us. It's the smell."]]],
  ] },
  ['bert', "So we've locked the shop.", 'slam', 'has-key'], ['cam', 'With you in it.'],
  ['cam', "One key. One game. Beat us and it's yours."], ['you', 'Ad if I lose?'], ['bert', "You're on the till."], ['cam', 'And then we play again.'],
  ['cam', 'Have a look round, if you like.'], ['bert', "Mind the buttons. They've gone off."],
]

/** The second time on. `wear`: they also offer to let the player wear it home. */
export const again = (score: number, wear: boolean): Beat[] => [
  ['cam', 'Look who it is, Bert.', 'in-cam', 'in-bert'], ['bert', "I'd know that smell anywhere."], ['you', 'Not again.', 'in-me', 'reek', 'sick'],
  ['cam', `${Word(score)} this time.`, 'has-slate'], ['bert', "It's matured."], ['bert', 'We kept your peg.', PEG_ON], ['you', 'How kide.'],
  ['cam', 'Same as before. Beat us and you walk out clean.', 'has-key'],
  ...(wear ? [
    ['bert', 'Or.'], ['cam', "Don't tell them about the or, Bert."], ['bert', 'Or you wear it home.'], ['cam', 'Three games. And everybody at the table gets a noseful.'],
  ] satisfies Say[] : [
    ['bert', 'What about the or, Cam?'], ['cam', 'Not while they still smell from last time, Bert.'],
  ] satisfies Say[]),
]

/** Beating them for the first time. */
export const WIN: Beat[] = [
  ['cam', 'Well.'], ['bert', 'Well.'], ['cam', "We've been beaten, Bert."], ['bert', 'I know, Cam. I was there.'],
  ['cam', "Nobody's beaten us since Grandad."], ['bert', 'Which time?'], ['you', 'So cad I go?'],
  ['cam', "Fair's fair. Give them the key, Bert."], ['bert', 'Here. It sticks a bit. Like the Brie.', 'given'],
  ['cam', "And let's have that peg back.", '-shock', ...PEG_OFF], ['bert', 'Go on. Have a sniff.'],
  { ask: [
    ['I can smell freedom.', [['cam', "That's the Cheddar."], ['bert', 'Easy mistake.']]],
    ['I can smell cheese.', [['bert', "That's us. Sorry."], ['cam', 'You get used to it. We did.']]],
  ] },
  ['cam', "That was the best game we've had in years."], ['bert', "It was the only game we've had in years."],
  ['cam', 'Anyone who beats us gets a hat. House rule.', ['hatted', 500], ['worn', 1100]], ['you', 'It suits me.'], ['bert', "It suits everybody. That's hats."],
  ['cam', 'Come and see us. Any time.'], ['bert', 'Only wash first.', 'cheesy'],
]

/** Beating them when they have been beaten before. */
export const WIN_AGAIN: Beat[] = [
  ['cam', 'Well. Again.'], ['bert', 'We should change that lock, Cam.'], ['you', 'So cad I go?'],
  ['cam', 'You know where the key is.'], ['bert', 'Same hook. Mind the Brie.', 'given'],
  ['cam', 'Peg back, please.', '-shock', ...PEG_OFF], ['you', "That's better."], ['bert', "Is it? We can't tell any more."],
  ['cam', 'See you next time.'], ['bert', 'They always say there is no next time, Cam.', 'cheesy'],
]

/** Losing to them. In turn, one for each loss while locked in; the last one comes round again after the others. */
export const LOSE: Beat[][] = [
  [
    ['cam', "That's us, then."], ['bert', "And that's you on the till."], ['you', 'Cad we go agaid?'],
    ['cam', "You'll have to. You're locked in."], ['bert', "I'll put the kettle on."],
  ],
  [
    ['bert', 'Beaten by cheesemongers.'], ['cam', 'Twice, Bert.'], ['you', 'I had do cards.'],
    ['cam', 'Nobody ever has any cards.'], ['bert', 'Ask the cards. They say it was you.'],
  ],
  [
    ['cam', "You're getting closer."], ['bert', 'Is that the game or the smell?'], ['you', 'Both.'],
    ['cam', "We'll go a bit easier this time."], ['bert', "Don't tell them that, Cam."],
  ],
  [
    ['cam', 'Grandad once lost nine in a row.'], ['bert', 'Eighteen, if you count him twice.'], ['you', 'What happeded?'],
    ['cam', 'He got good.'], ['bert', 'He got a slicer.'],
  ],
  [
    ['bert', "We've made you a name badge."], ['you', "I dod't wadt a badge."],
    ['cam', 'It says Trainee.'], ['bert', "There's a pension."],
  ],
]
/** Losing to them by a skunk or worse, whichever loss it is. */
export const LOSE_SKUNKED: Beat[] = [
  ['cam', 'Skunked. In front of two skunks.'], ['bert', "I didn't know where to look."], ['you', 'Sorry.'],
  ['cam', "Don't say sorry. Say deal."], ['bert', 'They can keep the peg, Cam.'],
]
export const lose = (tries: number, skunked: boolean): Beat[] => (skunked ? LOSE_SKUNKED : LOSE[(Math.max(1, tries) - 1) % LOSE.length])

/** On the way to a game with them. */
export const READY = "Ready? Best of luck. You'll want it."
export const READY_AGAIN = "We've kept your cards warm."

/** Anything else on the home screen. {x} is what was tapped. */
export const REFUSALS = [
  'You reach for {x}, but the smell is too much to handle.',
  '{x}? You cannot get within a yard of it.',
  'You hold your nose and try {x}. It does not help.',
  'Your eyes water. {x} will have to wait.',
]

/** How long a line stays up before the next one, in milliseconds. A tap moves on sooner. */
export const lineTime = (text: string) => 1050 + text.length * 40
