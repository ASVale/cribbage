import { pick } from './voices'

/** Cracker jokes. Written for this game, kept clean and kind: the repo is public and the audience is a family. */
export const JOKES: { q: string; a: string }[] = [
  { q: 'Why did Father Christmas lose at cribbage?', a: 'He kept saying ho ho ho when he should have said go.' },
  { q: 'What do sprouts and a nineteen hand have in common?', a: 'Nobody asked for either.' },
  { q: "What is a skunk's favourite carol?", a: 'Jingle smells.' },
  { q: 'Why was the jack so smug on Christmas morning?', a: 'He woke up as his nobs.' },
  { q: 'What does a snowman say when he cannot play a card?', a: 'Snow go.' },
  { q: 'Why did the turkey leave the card table?', a: 'It was afraid of getting stuffed.' },
  { q: 'Why are crackers bad at cribbage?', a: 'One pull and they show you everything.' },
  { q: 'Why are elves good at pegging?', a: 'They are used to small steps.' },
  { q: 'Why did Rudolph win the pegging?', a: 'He always nose when to say go.' },
  { q: 'What do you get if you cross a crib with a stocking?', a: 'Two cards nobody wanted, from someone who says they love you.' },
  { q: 'Why is the crib like Christmas dinner?', a: 'Everyone puts something in and the dealer gets the lot.' },
  { q: 'Why was the Christmas pudding skunked?', a: 'It went up in flames before the first corner.' },
  { q: "Where do pegs go on New Year's Eve?", a: 'Out.' },
  { q: 'Why did the three wise men love cribbage?', a: 'They were happy to follow the starter.' },
  { q: 'What did the angel on the tree say?', a: "I can see everybody's cards from up here." },
  { q: 'Why should you never play cards with a mince pie?', a: 'It always has something up its crust.' },
  { q: "What is the Muggins's favourite present?", a: 'Whatever you forgot to count.' },
  { q: 'Why do reindeer shuffle so badly?', a: 'Hooves.' },
  { q: 'What is fifteen two, fifteen four and a pair?', a: 'Socks. It is always socks.' },
  { q: 'Why is a cribbage board like a Christmas jumper?', a: 'Full of holes by January.' },
  { q: 'Why did the dealer bring the carving knife?', a: 'Somebody had to cut.' },
  { q: 'How many kings does it take to win at Christmas?', a: 'Three. But a pair still only scores two.' },
  { q: 'What is the best thing to throw in the crib at Christmas?', a: 'The sprouts.' },
  { q: 'What goes fifteen two, fifteen four, ho ho ho?', a: 'Father Christmas with a good hand.' },
  { q: 'Why does the ace hate Christmas dinner?', a: 'It only ever counts for one.' },
  { q: 'What do you call someone who pegs out before the pudding?', a: 'Unbearable until New Year.' },
  { q: 'Why did the pack of cards go to bed early on Christmas Eve?', a: 'It was all shuffled out.' },
  { q: 'Where does a cribbage player look first in a nativity scene?', a: 'The crib.' },
  { q: 'What did the loser say after the Christmas game?', a: 'Same time next year. And I am dealing.' },
  { q: 'Why did the tinsel win the hand?', a: 'It had a run all the way round the tree.' },
  { q: 'What do you call a hand of nothing on Christmas Eve?', a: 'A very quiet night.' },
  { q: 'Why did the gingerbread man throw away his fives?', a: 'He crumbled under pressure.' },
  { q: 'Why was the paper crown so pleased with itself?', a: 'It had just won a pull without holding a single card.' },
  { q: 'What did the starter card say on Boxing Day?', a: 'Do not mind me, I am just turning up again.' },
  { q: 'Why was the snowman such a calm player?', a: 'Nothing made him lose his cool, except a warm hand.' },
  { q: 'Why did the last peg hurry home?', a: 'It could smell the mince pies.' },
]

/** The same joke on every phone in a game, and different from one game to the next. */
export const jokeFor = (gameId: string) => JOKES[pick(gameId + ':joke', JOKES.length)]
