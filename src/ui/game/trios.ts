import type { CastId } from './voices'

/**
 * What three of the drawn people say before the first cut of a game for three: every three has its own lines, all
 * three speak, and none of these lines is used in a game for two. Said in the order written.
 * Key 'a|b|c' in the order of CAST (the family, then The Muggins).
 * This file is public along with the rest of the code: keep it kind, first names only, nothing private.
 */
export type Said = [who: CastId, text: string]

export const TRIOS: Record<string, [Said, Said, Said]> = {
  'alex|rachel|jack': [['jack', 'Two against one? Fine by me.'], ['rachel', 'Nobody is on your side, Jack.'], ['alex', "The hat is on nobody's side either."]],
  'alex|rachel|adam': [['rachel', 'Three players. I planned for two.'], ['adam', 'Shame.'], ['alex', 'Beans beat plans. Deal.']],
  'alex|rachel|simon': [['simon', 'One graduate, two hopefuls.'], ['alex', 'One hat, two bare heads.'], ['rachel', 'One winner. Me. Shall we?']],
  'alex|rachel|helena': [['helena', 'Be nice to each other, you two.'], ['rachel', 'We will. To each other.'], ['alex', 'Not to you, Helena. Sorry.']],
  'alex|rachel|richard': [['richard', "I'll keep score for all three of us."], ['rachel', "We'll check it, Dad."], ['alex', 'The hat will check it too.']],
  'alex|rachel|themuggins': [['themuggins', 'Two of you. Twice the mistakes.'], ['rachel', 'Watch him, Alex.'], ['alex', "You watch him. I'll watch the points."]],
  'alex|jack|adam': [['jack', 'Curls on both sides of you, Alex.'], ['alex', 'And beans on top. I like my chances.'], ['adam', 'I like mine. Quietly.']],
  'alex|jack|simon': [['alex', 'Two beards and a haircut waiting to happen.'], ['jack', 'The hair stays. The beards lose.'], ['simon', 'Mine graduated. It never loses.']],
  'alex|jack|helena': [['helena', 'Hats off and hair tidy, please.'], ['jack', 'Not a chance, Mum.'], ['alex', 'What he said, Helena.']],
  'alex|jack|richard': [['richard', 'A bean hat and a mop. Give me strength.'], ['jack', "You'll need it, Dad."], ['alex', 'Strength is what the beans are for.']],
  'alex|jack|themuggins': [['themuggins', 'One rushes. One daydreams about beans.'], ['jack', 'I do not rush.'], ['alex', 'I do daydream about beans.']],
  'alex|adam|simon': [['simon', 'Shall we go over the rules first?'], ['adam', 'Please, no.'], ['alex', 'Rule one: the hat cuts first.']],
  'alex|adam|helena': [['helena', "Somebody smile. It's only a game."], ['alex', "I'm smiling. Look."], ['adam', 'I am too. On the inside.']],
  'alex|adam|richard': [['richard', 'Three of us, one crib. Count carefully.'], ['adam', 'I always do.'], ['alex', 'I count in beans. It works out.']],
  'alex|adam|themuggins': [['themuggins', 'I only need one of you to slip.'], ['adam', "It won't be me."], ['alex', 'Why is everyone looking at me?']],
  'alex|simon|helena': [['helena', 'Two beards at my table. Very smart.'], ['simon', 'Mine is the qualified one.'], ['alex', 'Mine is the lucky one.']],
  'alex|simon|richard': [['richard', 'I learnt this before either of you had a beard.'], ['simon', 'And now we both have, Dad.'], ['alex', 'Double trouble. With a hat on.']],
  'alex|simon|themuggins': [['simon', 'He takes what you miss, Alex. It is in the book.'], ['alex', 'Then nobody miss anything.'], ['themuggins', 'Oh, somebody always does.']],
  'alex|helena|richard': [['alex', 'Shall I let you two have the first hand?'], ['helena', "How kind. We'll have all of them."], ['richard', 'She means it.']],
  'alex|helena|themuggins': [['helena', 'No snatching while I am here.'], ['themuggins', 'I never snatch. I collect.'], ['alex', "Collect somebody else's, then."]],
  'alex|richard|themuggins': [['richard', 'I have never missed a point in my life.'], ['themuggins', 'There is a first time for everything.'], ['alex', 'I hope it is his first time, not mine.']],

  'rachel|jack|adam': [['rachel', 'Right. Who wants to lose first?'], ['jack', 'Adam does. Look at his face.'], ['adam', 'This is my winning face.']],
  'rachel|jack|simon': [['simon', 'I have read up on three-handed play.'], ['jack', 'Of course you have.'], ['rachel', 'I wrote my own notes. They are better.']],
  'rachel|jack|helena': [['helena', 'No squabbling, you two.'], ['rachel', 'He started it.'], ['jack', 'I have not even cut yet!']],
  'rachel|jack|richard': [['richard', 'One hand each and no arguing.'], ['jack', 'She argues, Dad. I just win.'], ['rachel', 'I can do both at once.']],
  'rachel|jack|themuggins': [['themuggins', 'Keep bickering. I count while you do.'], ['rachel', 'Truce, Jack?'], ['jack', 'Truce. Until he is skunked.']],
  'rachel|adam|simon': [['rachel', 'Smile for the photo, both of you.'], ['simon', 'Certificate in or out of shot?'], ['adam', 'I am smiling.']],
  'rachel|adam|helena': [['helena', 'Have you both had enough to eat?'], ['rachel', 'Mum, we are about to play.'], ['adam', 'I could eat.']],
  'rachel|adam|richard': [['richard', 'I shall deal. Properly.'], ['rachel', 'We cut for it, Dad. Every time.'], ['adam', 'He knows. He always tries.']],
  'rachel|adam|themuggins': [['themuggins', 'The planner and the statue. Delightful.'], ['adam', 'Statues do not miss points.'], ['rachel', 'Neither do planners. Go home.']],
  'rachel|simon|helena': [['simon', 'Mum, tell her my certificate counts.'], ['helena', 'It counts for nothing at cards, dear.'], ['rachel', 'Thank you, Mum.']],
  'rachel|simon|richard': [['richard', 'Listen and learn, the pair of you.'], ['simon', 'I have a certificate in listening.'], ['rachel', 'I have a plan for not listening.']],
  'rachel|simon|themuggins': [['themuggins', 'A plan and a book. Neither can count.'], ['simon', 'The book says you are wrong.'], ['rachel', 'So does the plan. Page one.']],
  'rachel|helena|richard': [['rachel', 'Whoever loses does the washing up.'], ['richard', 'I washed up last time.'], ['helena', 'And you will again, dear.']],
  'rachel|helena|themuggins': [['helena', 'Mind your manners, whoever you are.'], ['themuggins', 'I say thank you for every point.'], ['rachel', 'You will not be saying it much.']],
  'rachel|richard|themuggins': [['richard', 'Keep an eye on him, Rachel.'], ['rachel', 'Both eyes, Dad.'], ['themuggins', 'Four eyes on me. Who is watching the cards?']],

  'jack|adam|simon': [['jack', 'Youngest cuts first. That is me.'], ['simon', 'That is not a rule.'], ['adam', 'Let him. He will still lose.']],
  'jack|adam|helena': [['helena', 'Such lovely curls on both of you.'], ['jack', 'Mine are lovelier.'], ['adam', 'Mine are tidier.']],
  'jack|adam|richard': [['richard', 'Hair out of your eyes, both of you.'], ['adam', 'I can see fine.'], ['jack', 'I can see your cards, Dad.']],
  'jack|adam|themuggins': [['themuggins', 'What is hiding in all that hair? Points?'], ['jack', 'Keep your hands out of it.'], ['adam', 'Mine too.']],
  'jack|simon|helena': [['helena', 'Simon, let Jack win one.'], ['simon', 'That is not how winning works, Mum.'], ['jack', 'I do not need letting!']],
  'jack|simon|richard': [['richard', 'Brains or speed. We shall see.'], ['simon', 'I am the brains.'], ['jack', 'Then I am the one who wins.']],
  'jack|simon|themuggins': [['themuggins', 'The fast one and the careful one.'], ['simon', 'Careful beats fast.'], ['jack', 'Fast has already pegged out.']],
  'jack|helena|richard': [['jack', 'Go easy on me. I am the youngest.'], ['helena', 'You are old enough to lose, darling.'], ['richard', 'And old enough to shuffle. Go on.']],
  'jack|helena|themuggins': [['helena', 'Count slowly, Jack. He is watching.'], ['jack', 'I only do fast, Mum.'], ['themuggins', 'Music to my ears.']],
  'jack|richard|themuggins': [['richard', 'Check every hand twice, Jack.'], ['jack', 'Once is plenty, Dad.'], ['themuggins', 'I do like this one.']],

  'adam|simon|helena': [['helena', 'Are you two enjoying yourselves?'], ['simon', 'Thoroughly, Mum.'], ['adam', 'Same.']],
  'adam|simon|richard': [['richard', 'No talking during the count.'], ['adam', 'Suits me.'], ['simon', 'May I talk between the counts?']],
  'adam|simon|themuggins': [['themuggins', 'One says nothing. One says too much.'], ['simon', 'I say exactly enough.'], ['adam', 'Quite.']],
  'adam|helena|richard': [['helena', 'Adam, would you like a cushion?'], ['adam', 'I would like a good crib.'], ['richard', 'You will get what you are dealt.']],
  'adam|helena|themuggins': [['themuggins', 'Nobody here looks worried. Yet.'], ['helena', 'We are never worried, dear.'], ['adam', 'This is my worried face. And my happy one.']],
  'adam|richard|themuggins': [['richard', 'He will not get a point from us.'], ['adam', 'Not one.'], ['themuggins', 'Such confidence. I collect that too.']],

  'simon|helena|richard': [['simon', 'I brought the certificate, in case.'], ['richard', 'In case of what?'], ['helena', 'Leave him be. It is very nice.']],
  'simon|helena|themuggins': [['simon', 'Mum, he is not in the rule book.'], ['helena', 'Then he had better behave.'], ['themuggins', 'I am on every page. Look closer.']],
  'simon|richard|themuggins': [['richard', 'Simon, count his hand as well as yours.'], ['simon', 'Already on it, Dad.'], ['themuggins', 'Hey. That is my job.']],

  'helena|richard|themuggins': [['helena', 'Richard, he has his eye on your points.'], ['richard', 'He can look. He cannot have them.'], ['themuggins', 'I only take what you leave me, dears.']],
}

/**
 * What the same three say after the game. Three conversations for every three, one for each of them winning, in the
 * order of the key: the winner speaks first and the other two answer. None of these lines is used anywhere else.
 */
export const TRIO_ENDS: Record<string, [[Said, Said, Said], [Said, Said, Said], [Said, Said, Said]]> = {
  'alex|rachel|jack': [
    [['alex', 'Beans on top. As it should be.'], ['rachel', 'Second is basically first.'], ['jack', 'Then third is basically second.']],
    [['rachel', 'Both of you. In one game. Lovely.'], ['jack', 'She is going to want a photo.'], ['alex', 'The hat is not smiling for it.']],
    [['jack', 'Curls beat beans and plans.'], ['alex', 'The beans are in shock.'], ['rachel', 'The plan is in the bin.']],
  ],
  'alex|rachel|adam': [
    [['alex', 'The hat thanks you both.'], ['adam', 'Tell the hat it is welcome.'], ['rachel', 'Tell the hat I want a rematch.']],
    [['rachel', 'Planned for two. Beat two.'], ['alex', 'She is going to tell everyone.'], ['adam', 'I am happy for her. Truly.']],
    [['adam', 'I won. Calm down, everyone.'], ['rachel', 'Nobody moved, Adam.'], ['alex', 'I clapped a bit.']],
  ],
  'alex|rachel|simon': [
    [['alex', 'One hat, one win.'], ['simon', 'I shall be writing to the board.'], ['rachel', 'Write that I came second.']],
    [['rachel', 'One winner. Told you.'], ['simon', 'The graduate takes notes.'], ['alex', 'The hat takes a nap.']],
    [['simon', 'Top of the class again.'], ['rachel', 'It is a class of three, Simon.'], ['alex', 'And two of us were not revising.']],
  ],
  'alex|rachel|helena': [
    [['alex', 'Sorry, both. The hat did it.'], ['helena', 'We forgive the hat, dear.'], ['rachel', 'I do not.']],
    [['rachel', 'I was nice to both of you. Then I won.'], ['helena', 'That is my girl.'], ['alex', 'I am making the tea, am I not?']],
    [['helena', 'Thank you both. That was lovely.'], ['alex', 'She says it so kindly.'], ['rachel', 'That is what makes it worse.']],
  ],
  'alex|rachel|richard': [
    [['alex', 'The hat kept score. I won.'], ['richard', 'I kept score. He did. Annoyingly.'], ['rachel', 'I checked both. Still annoying.']],
    [['rachel', 'Check the score now, Dad.'], ['richard', 'I have. Three times.'], ['alex', 'It does not change, Richard.']],
    [['richard', 'Score kept. Game won.'], ['rachel', 'We checked it, Dad. Sadly correct.'], ['alex', 'The hat found no mistakes.']],
  ],
  'alex|rachel|themuggins': [
    [['alex', 'I watched the points. All mine.'], ['rachel', 'And I watched him. Team effort.'], ['themuggins', 'I hate teams.']],
    [['rachel', 'Nothing slipped past me.'], ['themuggins', 'Nothing. I am starving.'], ['alex', 'Have a bean.']],
    [['themuggins', 'Two of you. Twice the takings.'], ['alex', 'You were meant to watch him!'], ['rachel', 'You were meant to count!']],
  ],
  'alex|jack|adam': [
    [['alex', 'Beans beat curls. Both sets.'], ['jack', 'My curls slipped.'], ['adam', 'Mine did not. I just lost.']],
    [['jack', 'The loud curls win.'], ['adam', 'They are very loud.'], ['alex', 'The hat cannot hear itself think.']],
    [['adam', 'I liked my chances. Quietly.'], ['jack', 'You could at least cheer.'], ['alex', 'That was the cheer, Jack.']],
  ],
  'alex|jack|simon': [
    [['alex', 'The beard with the hat wins.'], ['simon', 'My beard objects.'], ['jack', 'My hair saw it coming.']],
    [['jack', 'The hair stays. The hair wins.'], ['alex', 'Two beards, no excuses.'], ['simon', 'I have several excuses. Written down.']],
    [['simon', 'The qualified beard wins.'], ['alex', 'Mine wants to see the paperwork.'], ['jack', 'I am growing one tomorrow.']],
  ],
  'alex|jack|helena': [
    [['alex', 'The hat stayed on. The hat won.'], ['helena', 'Then it may stay on for dinner.'], ['jack', 'What about my hair, Mum?']],
    [['jack', 'Untidy hair. Tidy win.'], ['helena', 'Very good, darling. Now brush it.'], ['alex', 'He never will, Helena.']],
    [['helena', 'Hats off to me, I think.'], ['alex', 'The hat stays on. But well played.'], ['jack', 'Fine. I will get the comb.']],
  ],
  'alex|jack|richard': [
    [['alex', 'Strength from the beans, Richard.'], ['richard', 'I am never eating them again.'], ['jack', 'More for the hat.']],
    [['jack', 'The mop wins, Dad.'], ['richard', 'Give me strength. Again.'], ['alex', 'Have some beans, Richard.']],
    [['richard', 'No hat. No mop. Just counting.'], ['jack', 'Counting is not a hairstyle, Dad.'], ['alex', 'It did beat two of them.']],
  ],
  'alex|jack|themuggins': [
    [['alex', 'I stopped daydreaming just in time.'], ['jack', 'I never rushed. I still lost.'], ['themuggins', 'And I went hungry. Rude.']],
    [['jack', 'See? Fast and careful.'], ['themuggins', 'Fast, careful and no fun at all.'], ['alex', 'I was thinking about beans again.']],
    [['themuggins', 'One rushed. One dreamed. I dined.'], ['jack', 'I rushed a little.'], ['alex', 'It was a lovely dream, though.']],
  ],
  'alex|adam|simon': [
    [['alex', 'Rule one worked.'], ['simon', 'That was never a rule.'], ['adam', 'It is now.']],
    [['adam', 'Done.'], ['simon', 'Would you like to say a few words?'], ['alex', 'That was the few words.']],
    [['simon', 'We should have gone over the rules.'], ['adam', 'You won. Stop talking.'], ['alex', 'Let him. He has earned one page.']],
  ],
  'alex|adam|helena': [
    [['alex', 'Now I am really smiling.'], ['adam', 'So am I. Still on the inside.'], ['helena', 'Lovely smiles, both of you.']],
    [['adam', 'I won. I may smile later.'], ['helena', 'I will wait up for it, love.'], ['alex', 'Somebody get a camera ready.']],
    [['helena', 'It is only a game, dears.'], ['alex', 'You say that when you win, Helena.'], ['adam', 'Every time.']],
  ],
  'alex|adam|richard': [
    [['alex', 'It worked out in beans, Richard.'], ['richard', 'I do not accept beans as proof.'], ['adam', 'The board does.']],
    [['adam', 'I counted carefully. As told.'], ['richard', 'Too carefully, if you ask me.'], ['alex', 'Nobody asked the hat either.']],
    [['richard', 'Carefully counted, that.'], ['adam', 'We know. We watched.'], ['alex', 'For what felt like an hour.']],
  ],
  'alex|adam|themuggins': [
    [['alex', 'See? Nobody needed to look at me.'], ['adam', 'We looked anyway.'], ['themuggins', 'I looked hardest. Nothing.']],
    [['adam', 'Told you it would not be me.'], ['themuggins', 'It was not anybody. Tragic.'], ['alex', 'I only nearly slipped.']],
    [['themuggins', 'One of you slipped. I shall not say who.'], ['adam', 'It was Alex.'], ['alex', 'It was the hat.']],
  ],
  'alex|simon|helena': [
    [['alex', 'The lucky beard it is.'], ['simon', 'Luck is not a qualification.'], ['helena', 'You both look very smart, dear.']],
    [['simon', 'Qualified, as I said.'], ['helena', 'We are very proud, Simon.'], ['alex', 'My beard is a bit proud too.']],
    [['helena', 'No beard needed, it turns out.'], ['simon', 'I shall note that down.'], ['alex', 'Mine feels a bit silly now.']],
  ],
  'alex|simon|richard': [
    [['alex', 'Double trouble. Mostly me.'], ['richard', 'In my day hats came off indoors.'], ['simon', 'In his day he also won, Alex.']],
    [['simon', 'The beard learnt fast, Dad.'], ['richard', 'It learnt from me.'], ['alex', 'Mine learnt from a tin of beans.']],
    [['richard', 'No beard. No hat. No problem.'], ['simon', 'We let you, Dad.'], ['alex', 'We did not. He was just better.']],
  ],
  'alex|simon|themuggins': [
    [['alex', 'Nobody missed anything. Least of all me.'], ['simon', 'It is in the book now, Alex.'], ['themuggins', 'I am burning that book.']],
    [['simon', 'By the book, and nothing for him.'], ['themuggins', 'Dreadful book. No pictures of me.'], ['alex', 'I only read the bean chapter.']],
    [['themuggins', 'Somebody always does. I said so.'], ['simon', 'Page nine. I skipped it.'], ['alex', 'I never opened it.']],
  ],
  'alex|helena|richard': [
    [['alex', 'I did offer you the first hand.'], ['helena', 'And took all the rest, dear.'], ['richard', 'I blame the hat.']],
    [['helena', 'I did say all of them.'], ['richard', 'She did mean it.'], ['alex', 'I believed her. It did not help.']],
    [['richard', 'Two against me and I still won.'], ['helena', 'Nobody was against you, dear.'], ['alex', 'I was, Richard. Very much.']],
  ],
  'alex|helena|themuggins': [
    [['alex', 'Nothing left to collect.'], ['themuggins', 'An empty bag. How sad.'], ['helena', 'Good. Now say well played.']],
    [['helena', 'No snatching, and no need to.'], ['themuggins', 'She watched me the whole time.'], ['alex', 'She watched me too.']],
    [['themuggins', 'Collected, with thanks.'], ['helena', 'Those were not yours to take.'], ['alex', 'Some of those were definitely mine.']],
  ],
  'alex|richard|themuggins': [
    [['alex', 'It was not my first time either.'], ['richard', 'Nor mine. He got nothing.'], ['themuggins', 'The two of you are no fun.']],
    [['richard', 'Still never missed a point.'], ['themuggins', 'Not one. I counted. Twice.'], ['alex', 'I missed a few. Only he noticed.']],
    [['themuggins', 'There was a first time, Richard.'], ['richard', 'I am cleaning my glasses.'], ['alex', 'It was my first time too. And second.']],
  ],

  'rachel|jack|adam': [
    [['rachel', 'Nobody had to lose first. Both did.'], ['jack', 'Adam lost more.'], ['adam', 'I lost with better manners.']],
    [['jack', 'Who lost first, then?'], ['rachel', 'We are not counting that.'], ['adam', 'I am. It was Rachel.']],
    [['adam', 'This was my winning face all along.'], ['jack', 'It never changed!'], ['rachel', 'I am taking a photo to compare.']],
  ],
  'rachel|jack|simon': [
    [['rachel', 'My notes were better.'], ['simon', 'May I borrow them?'], ['jack', 'May I burn them?']],
    [['jack', 'No notes. No reading. Just winning.'], ['simon', 'That cannot be right.'], ['rachel', 'Check his sleeves, Simon.']],
    [['simon', 'It pays to read up.'], ['jack', 'Of course it does.'], ['rachel', 'Send me the reading list.']],
  ],
  'rachel|jack|helena': [
    [['rachel', 'I finished it, Mum. He started it.'], ['jack', 'I want that written down.'], ['helena', 'Shake hands, the pair of you.']],
    [['jack', 'I cut. I won. No squabbling.'], ['rachel', 'There will be some squabbling.'], ['helena', 'Not at my table, darling.']],
    [['helena', 'That is what squabbling gets you.'], ['jack', 'She distracted me, Mum.'], ['rachel', 'He distracted himself.']],
  ],
  'rachel|jack|richard': [
    [['rachel', 'Argued and won. Both at once.'], ['richard', 'She gets that from her mother.'], ['jack', 'She gets the luck from me.']],
    [['jack', 'I just win, Dad. Like I said.'], ['richard', 'You argued as well.'], ['rachel', 'He did. I have it in my notes.']],
    [['richard', 'One hand each. Most of them mine.'], ['jack', 'That is not how hands work, Dad.'], ['rachel', 'No arguing, Jack. He said.']],
  ],
  'rachel|jack|themuggins': [
    [['rachel', 'The truce worked. For me.'], ['jack', 'That was not the truce.'], ['themuggins', 'I love it when they fall out.']],
    [['jack', 'Truce over. I won.'], ['rachel', 'It was a short truce.'], ['themuggins', 'And a long wait for nothing.']],
    [['themuggins', 'You bickered. I counted. Thank you.'], ['rachel', 'This is your fault, Jack.'], ['jack', 'It is always my fault.']],
  ],
  'rachel|adam|simon': [
    [['rachel', 'Now smile for the winner.'], ['adam', 'This is the smile.'], ['simon', 'I will hold the certificate lower.']],
    [['adam', 'You may take the photo now.'], ['rachel', 'Are you smiling in it?'], ['simon', 'He is. You can tell by the eyebrows.']],
    [['simon', 'Certificate in shot, please.'], ['rachel', 'It is blocking my face, Simon.'], ['adam', 'I will stand behind it.']],
  ],
  'rachel|adam|helena': [
    [['rachel', 'Won on an empty stomach, Mum.'], ['helena', 'Then you have earned your tea.'], ['adam', 'Have I?']],
    [['adam', 'I won. Now I could really eat.'], ['helena', 'Sit down, love. I will bring it.'], ['rachel', 'Winners get served? Since when?']],
    [['helena', 'Now, who is hungry?'], ['adam', 'Me. Still.'], ['rachel', 'I have lost my appetite.']],
  ],
  'rachel|adam|richard': [
    [['rachel', 'We cut for it, and I won it.'], ['richard', 'I would have dealt you worse.'], ['adam', 'He would.']],
    [['adam', 'Properly dealt. Properly won.'], ['richard', 'I taught him that.'], ['rachel', 'You did not, Dad.']],
    [['richard', 'That is how you deal with it.'], ['rachel', 'You did not even deal, Dad.'], ['adam', 'He will say he did.']],
  ],
  'rachel|adam|themuggins': [
    [['rachel', 'Planners do not miss. Told you.'], ['adam', 'Neither do statues. We just lost.'], ['themuggins', 'To her. I feel your pain.']],
    [['adam', 'The statue wins.'], ['themuggins', 'Not a crumb. Stone cold.'], ['rachel', 'I planned to come second. Honestly.']],
    [['themuggins', 'Delightful. Truly delightful.'], ['rachel', 'The plan needs a lock on it.'], ['adam', 'I did move. Once. He saw.']],
  ],
  'rachel|simon|helena': [
    [['rachel', 'No certificate needed, Simon.'], ['simon', 'Mum, she is doing it again.'], ['helena', 'She won, dear. Let her.']],
    [['simon', 'So it does count, Mum.'], ['helena', 'This once, dear.'], ['rachel', 'It was the cards, not the paper.']],
    [['helena', 'Certificates and plans. And still me.'], ['rachel', 'Thank you for nothing, Mum.'], ['simon', 'May I have a certificate for second?']],
  ],
  'rachel|simon|richard': [
    [['rachel', 'The plan worked. I did not listen.'], ['richard', 'It shows.'], ['simon', 'I listened and came second. Noted.']],
    [['simon', 'I listened. I learnt. I won.'], ['richard', 'That is my boy.'], ['rachel', 'That is my cue to leave.']],
    [['richard', 'Did you both learn something?'], ['simon', 'Yes. Do not play Dad.'], ['rachel', 'I learnt to hide the fives.']],
  ],
  'rachel|simon|themuggins': [
    [['rachel', 'Page one of the plan: win.'], ['simon', 'Page two of the book agrees.'], ['themuggins', 'I was on neither page.']],
    [['simon', 'The book was right.'], ['themuggins', 'The book is a bore.'], ['rachel', 'The plan is having a word with the book.']],
    [['themuggins', 'Neither could count. As promised.'], ['simon', 'There is a misprint in the book.'], ['rachel', 'There is a hole in the plan.']],
  ],
  'rachel|helena|richard': [
    [['rachel', 'Washing up for two, then.'], ['richard', 'I shall wash. Your mother dries.'], ['helena', 'Your father dries, dear.']],
    [['helena', 'Told you, dear. Gloves on.'], ['richard', 'That is twice running!'], ['rachel', 'I will dry, Dad. Slowly.']],
    [['richard', 'No washing up for me!'], ['helena', 'Enjoy it, dear. It is the last time.'], ['rachel', 'Where are the gloves, Mum?']],
  ],
  'rachel|helena|themuggins': [
    [['rachel', 'He did not say thank you once.'], ['themuggins', 'I had nothing to say it for.'], ['helena', 'Manners cost nothing, you know.']],
    [['helena', 'Manners win games.'], ['themuggins', 'Mine never have.'], ['rachel', 'Mine neither, Mum.']],
    [['themuggins', 'Thank you. Thank you. Thank you.'], ['helena', 'That is quite enough thanking.'], ['rachel', 'He counted them out loud, Mum.']],
  ],
  'rachel|richard|themuggins': [
    [['rachel', 'Both eyes on him. Both hands on the win.'], ['richard', 'Well watched. He got nothing.'], ['themuggins', 'Four eyes. It is not fair.']],
    [['richard', 'I watched him and the cards.'], ['themuggins', 'Show-off.'], ['rachel', 'I only watched him. That was the problem.']],
    [['themuggins', 'Nobody watched the cards. I did say.'], ['richard', 'Rachel, you had one job.'], ['rachel', 'So did you, Dad.']],
  ],

  'jack|adam|simon': [
    [['jack', 'Youngest cuts first. Youngest wins.'], ['simon', 'Still not a rule.'], ['adam', 'It is starting to look like one.']],
    [['adam', 'He lost. As I said.'], ['jack', 'You did not have to say it twice.'], ['simon', 'That is his longest speech yet.']],
    [['simon', 'The rules are the rules.'], ['jack', 'You made half of them up.'], ['adam', 'The winning half.']],
  ],
  'jack|adam|helena': [
    [['jack', 'Lovelier curls, lovelier score.'], ['adam', 'Tidier curls, tidier defeat.'], ['helena', 'You are both lovely. I lost.']],
    [['adam', 'Tidy wins.'], ['jack', 'Mine got in my eyes.'], ['helena', 'I did say, darling.']],
    [['helena', 'Not a curl out of place. Nor a point.'], ['jack', 'Did the compliment put us off?'], ['adam', 'It worked on me.']],
  ],
  'jack|adam|richard': [
    [['jack', 'I really could see your cards, Dad.'], ['richard', 'I knew it.'], ['adam', 'I saw nothing. As usual.']],
    [['adam', 'I could see fine. I said so.'], ['richard', 'Evidently.'], ['jack', 'I could not. Hair.']],
    [['richard', 'Clear eyes win games.'], ['jack', 'I am getting a hairband.'], ['adam', 'I am not.']],
  ],
  'jack|adam|themuggins': [
    [['jack', 'Nothing in the hair but talent.'], ['themuggins', 'I checked. Only hair.'], ['adam', 'He checked mine too.']],
    [['adam', 'Nothing in mine for you either.'], ['themuggins', 'Two heads of hair and not a point.'], ['jack', 'There might be a biscuit in mine.']],
    [['themuggins', 'Found them. They were in the curls.'], ['jack', 'Those were my points!'], ['adam', 'Some were mine.']],
  ],
  'jack|simon|helena': [
    [['jack', 'Nobody let me. I just won.'], ['simon', 'I was about to let you.'], ['helena', 'Of course you were, dear.']],
    [['simon', 'That is how winning works, Mum.'], ['helena', 'So I see. Poor Jack.'], ['jack', 'I am fine! Again!']],
    [['helena', 'Now nobody has to let anybody.'], ['jack', 'Did you let us lose, Mum?'], ['simon', 'She did not. I checked.']],
  ],
  'jack|simon|richard': [
    [['jack', 'Speed. Told you.'], ['simon', 'Brains came a close second.'], ['richard', 'And wisdom came third. Hmph.']],
    [['simon', 'Brains, Dad.'], ['richard', 'They are my brains. You borrowed them.'], ['jack', 'Nobody lent me any.']],
    [['richard', 'Neither. It was patience.'], ['jack', 'I do not have that one.'], ['simon', 'It is not on the syllabus.']],
  ],
  'jack|simon|themuggins': [
    [['jack', 'Fast pegged out first.'], ['simon', 'Careful was nearly there.'], ['themuggins', 'Hungry is still here.']],
    [['simon', 'Careful beats fast. And thieves.'], ['jack', 'By about two holes.'], ['themuggins', 'By all of mine.']],
    [['themuggins', 'The fast one fed me best.'], ['jack', 'It was a snack, not a meal.'], ['simon', 'I fed him too. Page twelve says so.']],
  ],
  'jack|helena|richard': [
    [['jack', 'Nobody went easy. I won anyway.'], ['helena', 'Well done, darling.'], ['richard', 'Now shuffle.']],
    [['helena', 'Old enough to lose, both of you.'], ['richard', 'I am certainly old enough.'], ['jack', 'I am too young for this.']],
    [['richard', 'Age wins, Jack.'], ['jack', 'You have had more practice.'], ['helena', 'Decades of it, darling.']],
  ],
  'jack|helena|themuggins': [
    [['jack', 'Fast and nothing missed, Mum.'], ['helena', 'I am amazed, darling.'], ['themuggins', 'I am heartbroken.']],
    [['helena', 'Slowly does it.'], ['jack', 'I counted at your speed, Mum.'], ['themuggins', 'It was like watching paint dry.']],
    [['themuggins', 'Music, I said. A whole concert.'], ['helena', 'I did tell you, Jack.'], ['jack', 'I only missed a few.']],
  ],
  'jack|richard|themuggins': [
    [['jack', 'Once was plenty, Dad.'], ['richard', 'This time.'], ['themuggins', 'I liked him better before.']],
    [['richard', 'Twice. Every hand. That is why.'], ['jack', 'It takes so long, Dad.'], ['themuggins', 'And leaves so little.']],
    [['themuggins', 'Once was not plenty. Thank you, Jack.'], ['richard', 'What did I tell you?'], ['jack', 'Twice. I know. Twice.']],
  ],

  'adam|simon|helena': [
    [['adam', 'I enjoyed that.'], ['simon', 'You could look as if you did.'], ['helena', 'He does, dear. Look at the thumbs.']],
    [['simon', 'Thoroughly enjoyable, Mum.'], ['helena', 'I am so glad, dear.'], ['adam', 'Same. Less so.']],
    [['helena', 'I enjoyed myself most of all.'], ['simon', 'We noticed, Mum.'], ['adam', 'Good for you.']],
  ],
  'adam|simon|richard': [
    [['adam', 'I did not say a word.'], ['simon', 'You did not need to. Sadly.'], ['richard', 'Take note, Simon.']],
    [['simon', 'May I talk now?'], ['richard', 'You have earned one sentence.'], ['adam', 'Make it short.']],
    [['richard', 'Silence, and a win. Perfect.'], ['simon', 'I had a lot to say about that.'], ['adam', 'I had nothing.']],
  ],
  'adam|simon|themuggins': [
    [['adam', 'Nothing said. Nothing missed.'], ['simon', 'He is impossible to rob.'], ['themuggins', 'Or to talk to.']],
    [['simon', 'Exactly enough. As I said.'], ['themuggins', 'Too much. And none of it for me.'], ['adam', 'Agreed.']],
    [['themuggins', 'One of you talked a point away.'], ['adam', 'Not me.'], ['simon', 'I was explaining the rules!']],
  ],
  'adam|helena|richard': [
    [['adam', 'I got the good crib.'], ['helena', 'And no cushion needed.'], ['richard', 'He was dealt it. I saw.']],
    [['helena', 'I shall have the cushion, then.'], ['richard', 'You dealt yourself that crib.'], ['adam', 'She cut for it. I watched.']],
    [['richard', 'You get what you are dealt. I got it all.'], ['adam', 'I would like the cushion now.'], ['helena', 'Here you are, love.']],
  ],
  'adam|helena|themuggins': [
    [['adam', 'Still not worried.'], ['helena', 'You never looked it, love.'], ['themuggins', 'I am worried. About my supper.']],
    [['helena', 'Never worried, dear. Not once.'], ['themuggins', 'She did not blink either.'], ['adam', 'I taught her that.']],
    [['themuggins', 'Now somebody looks worried.'], ['helena', 'Not at all, dear. Only cross.'], ['adam', 'This is my cross face.']],
  ],
  'adam|richard|themuggins': [
    [['adam', 'Not one. As I said.'], ['richard', 'Not one from me either.'], ['themuggins', 'I collected nothing. Twice.']],
    [['richard', 'Not a point for him. All for me.'], ['adam', 'I helped.'], ['themuggins', 'You both helped. Yourselves.']],
    [['themuggins', 'I collected the confidence too.'], ['richard', 'Adam, was that you?'], ['adam', 'It was you, Dad.']],
  ],

  'simon|helena|richard': [
    [['simon', 'In case of this.'], ['richard', 'Put it away now.'], ['helena', 'Let him hold it up, dear.']],
    [['helena', 'It is still a very nice certificate.'], ['simon', 'Thank you, Mum. It did not help.'], ['richard', 'It never has.']],
    [['richard', 'No certificate. Just cards.'], ['simon', 'I could make you one, Dad.'], ['helena', 'He would like that, really.']],
  ],
  'simon|helena|themuggins': [
    [['simon', 'He is in the book now. Under losers.'], ['themuggins', 'Spelt correctly, I hope.'], ['helena', 'Simon, be gracious.']],
    [['helena', 'He behaved. Mostly.'], ['themuggins', 'I had no choice. She was watching.'], ['simon', 'I am adding her to the rules.']],
    [['themuggins', 'Every page, I said.'], ['simon', 'I am ordering a newer edition.'], ['helena', 'We should have looked closer, dear.']],
  ],
  'simon|richard|themuggins': [
    [['simon', 'Counted his hand too. He had nothing.'], ['richard', 'Good work, Simon.'], ['themuggins', 'My own job, done to me.']],
    [['richard', 'Both hands counted. Both right.'], ['simon', 'Three, Dad. I did his as well.'], ['themuggins', 'Leave my hand alone!']],
    [['themuggins', 'You counted mine. Who counted yours?'], ['simon', 'Dad was going to.'], ['richard', 'I thought you were.']],
  ],

  'helena|richard|themuggins': [
    [['helena', 'He looked. He did not have them.'], ['richard', 'Nor did I, as it turns out.'], ['themuggins', 'Nor me. She kept the lot.']],
    [['richard', 'He could look all he liked.'], ['themuggins', 'And I did. For nothing.'], ['helena', 'Well done, dear. Kettle on.']],
    [['themuggins', 'You left me plenty, dears.'], ['richard', 'Helena, that was your crib.'], ['helena', 'It was yours, dear.']],
  ],
}
