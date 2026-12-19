import { pick } from './voices'

/** Cracker jokes. Written for this game, kept clean and kind: the repo is public and the audience is a family. */
export const JOKES: { q: string; a: string }[] = [
  // The crib
  { q: 'Why do cribbage players love Boxing Day?', a: 'They have been putting cards in the box all year.' },
  { q: 'What do you get if you cross a crib with a stocking?', a: 'Two cards nobody wanted, from someone who says they love you.' },
  { q: 'Why is the crib like Christmas dinner?', a: 'Everyone puts something in and the dealer gets the lot.' },
  { q: 'Why do sprouts never get a game of cribbage?', a: 'Nobody wants them in the hand, and nobody wants them in the crib.' },
  { q: "What is the dealer's favourite part of the turkey?", a: 'The crib-lets.' },
  { q: 'Where does a cribbage player look first in a nativity scene?', a: 'The crib.' },
  // The count
  { q: 'What is fifteen two, fifteen four and a pair?', a: 'Socks. It is always socks.' },
  { q: 'Why is cribbage like Christmas shopping?', a: 'You count to fifteen, then to thirty-one, and you are still two short.' },
  { q: 'What do you call a hand worth nothing on Christmas Eve?', a: 'Silent night.' },
  { q: 'What is worse than nineteen in your hand?', a: 'Nineteen sprouts on your plate.' },
  { q: 'What do you call three kings turning up at Christmas?', a: 'A pair royal.' },
  { q: 'What do you call a run of three at Christmas?', a: 'Turkey, turkey sandwiches, turkey curry.' },
  { q: 'What did the Christmas pudding say when it was dealt twenty-nine?', a: 'I am on fire.' },
  { q: 'Why did the jack put on a paper crown?', a: 'One for his nob.' },
  { q: 'How many cribbage players does it take to pull a cracker?', a: 'Two, and a third to check the count.' },
  { q: "What is the Muggins's favourite present?", a: 'Whatever you forgot to count.' },
  // Pegging
  { q: 'Why did Father Christmas lose the pegging?', a: 'He kept saying ho ho ho when he should have said go.' },
  { q: 'What does a snowman say when he cannot play a card?', a: 'Snow go.' },
  { q: 'Why did the mince pie say go?', a: 'It could not fit another one in.' },
  { q: 'Why was the candle so excited at the card table?', a: 'It was nearly out.' },
  { q: 'Why is the last card like the last roast potato?', a: 'Whoever gets it is quietly delighted.' },
  { q: 'Why did the elf get skunked?', a: 'He came up a little short.' },
  { q: 'What did the peg say when it reached the last hole?', a: 'Home for Christmas.' },
  { q: 'What did one peg say to the other on Christmas Eve?', a: 'Do not wait up. I am going round the corner.' },
  { q: "Where do pegs go on New Year's Eve?", a: 'Out.' },
  { q: 'What do you call someone who pegs out before the pudding?', a: 'Unbearable until New Year.' },
  // The cards and the cut
  { q: 'Why did the dealer bring the carving knife?', a: 'Somebody had to cut.' },
  { q: 'What did the starter card say to the turkey?', a: 'Cheer up. I get cut every single deal.' },
  { q: 'Why do reindeer shuffle so badly?', a: 'Hooves.' },
  { q: 'Why is Rudolph hopeless at bluffing?', a: 'His nose lights up every time he is dealt a five.' },
  { q: 'Why are crackers bad at cribbage?', a: 'One pull and they show you everything.' },
  { q: 'Why did the three wise men take up cribbage?', a: 'They would follow a star-ter anywhere.' },
  { q: 'What did the angel on the tree say?', a: "I can see everybody's cards from up here." },
  { q: 'Why did the snowman throw away his fives?', a: 'He had a meltdown.' },
  { q: 'What does the king of hearts do at three on Christmas Day?', a: 'Gives a speech. Nobody at the table stops counting.' },
  { q: 'Why did the tinsel win the hand?', a: 'It had a run all the way round the tree.' },
  // The board and the table
  { q: 'What do cribbage players drink at Christmas?', a: 'Peg nog.' },
  { q: 'Why is a cribbage board like a Christmas jumper?', a: 'Full of holes by January.' },
  { q: 'What did the board say to the pegs on Christmas morning?', a: 'You two again. I asked for socks.' },
  { q: 'What do a cribbage board and a Christmas tree have in common?', a: 'By Boxing Day one has lost its needles and the other its pegs.' },
  { q: "What is a skunk's favourite carol?", a: 'Jingle smells.' },
  { q: 'What did the loser say after the Christmas game?', a: 'Same time next year. And I am dealing.' },
]

/** The same joke on every phone in a game, and different from one game to the next. */
export const jokeFor = (gameId: string) => JOKES[pick(gameId + ':joke', JOKES.length)]
