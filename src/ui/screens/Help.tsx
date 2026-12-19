import { useEffect, useState, type ReactNode } from 'react'
import { parseCards } from '../../engine/score'
import { useCribName } from '../cribName'
import { Icon } from '../kit'
import { PlayingCard } from './deps'
import { canPrompt, dismissInstallHint, isIOS, isStandalone, onInstallChange, promptInstall } from './install'
import { Page, Section, TopBar } from './parts'

function Fig({ cards, caption, picked = [] }: { cards: string; caption: string; picked?: number[] }) {
  return (
    <figure style={{ margin: 0 }} className="stack">
      <div className="rules-fig">
        {parseCards(cards).map((c, i) => <PlayingCard key={c} card={c} width={46} selected={picked.includes(i)} />)}
      </div>
      <figcaption className="dim small" style={{ textAlign: 'center' }}>{caption}</figcaption>
    </figure>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <Section title={title}><div className="panel stack rules">{children}</div></Section>
}

export function Rules() {
  const t = useCribName()
  return (
    <Page>
      <TopBar title="How to play" back="#/profile" />
      <Block title="The aim">
        <p>Be first to move your pegs round the board to 121, or 61 in a short game. Points come from the cards you play and the hand you keep. Up to six can play, on their own or in pairs.</p>
      </Block>
      <Block title="1. Deal and throw">
        <p>{t('The dealer shuffles: shake the phone for as long as you like, or tap the deck. Everyone throws cards face down to the crib. The crib belongs to the dealer and is counted last.')}</p>
        <ul>
          <li>{t('2 players: six cards each, throw two to the crib.')}</li>
          <li>{t('3 players: five each, throw one. One card from the deck goes to the crib as well.')}</li>
          <li>{t('4 players: five each, throw one.')}</li>
          <li>{t('5 players: five each, throw one. The dealer gets four cards and throws none.')}</li>
          <li>{t('6 players: as with five, and one more player gets four and throws none: the player on the dealer\'s right, or the dealer\'s partner in pairs.')}</li>
        </ul>
        <p>{t('Everyone ends with four cards, and the crib always has four. Some players call the crib the box. You can change the name in your profile settings.')}</p>
      </Block>
      <Block title="Playing in pairs">
        <p>With 4, 5 or 6 players you can play in pairs. Partners share one score and one set of pegs, and the first pair to peg out wins.</p>
        <ul>
          <li><b>4 or 6 players</b>: two or three pairs. Partners sit opposite each other and play their own hands.</li>
          <li><b>5 players</b>: two pairs and one player on their own. Each pair shares one hand, and either partner can play it. It is dealt like a three-player game, so the player on their own is not outnumbered.</li>
          <li>Turns go round the table, so the pairs take turns: pair 1, pair 2, pair 1, pair 2.</li>
          <li>Nobody takes muggins from their partner.</li>
        </ul>
        <p>On the setup screen, tap one player and then another to swap them, or press Mix the pairs.</p>
      </Block>
      <Block title="2. The cut">
        <p>The player after the dealer cuts the deck and the top card is turned up. It counts with every hand. If it is a jack, the dealer pegs 2 for his heels.</p>
      </Block>
      <Block title="3. Pegging">
        <p>Take turns laying cards, never taking the total above 31. Points score themselves as each card goes down:</p>
        <ul>
          <li>Total of 15: 2. Total of 31: 2.</li>
          <li>Pair: 2. Three of a kind: 6. Four: 12.</li>
          <li>Run of three or more, in any order: 1 a card.</li>
          <li>No card fits? Press Can't go and the turn passes on.</li>
          <li>When nobody can go on, the last player to lay a card presses Done for 1. Then the total starts again from 0.</li>
        </ul>
      </Block>
      <Block title="4. The count">
        <p>Each hand is counted with the cut card, starting after the dealer.</p>
        <Fig cards="4H 5S 5C 6D JH" caption="Four fifteens 8, a pair 2, two runs 6: 16 in all" />
        <ul>
          <li>{t('Four cards of one suit in your hand: 4, or 5 with the cut card. The crib needs all five.')}</li>
          <li>The jack of the cut card's suit in your hand: one for his nob.</li>
        </ul>
      </Block>
      <Block title="Counting by tapping">
        <p>{t('Hands and cribs do not count themselves. You find the points, like at a real table.')}</p>
        <Fig cards="7S 8H 9D 2C" picked={[0, 1]} caption="Tap 7 and 8, then Score: fifteen for 2" />
        <ol>
          <li>Tap the cards of one combination. Tap again to put a card back.</li>
          <li>Press Score. A wrong choice costs nothing.</li>
          <li>Repeat for each combination, then press Done.</li>
        </ol>
        <p>{t('Hands are counted in turn, starting after the dealer. The dealer counts their hand and then their crib, which is shown in an amber panel marked Crib. The row at the top shows whose turn it is to count. When someone else counts, the cards of each combination lift as it is scored.')}</p>
        <p>One choice can count twice: 4, 5, 6 is a run and a fifteen, and scores both. Three or four of a kind can be taken in one go. A double run is counted as its two runs plus the pair.</p>
      </Block>
      <Block title="Missed points">
        <p>Only the count can miss points. Pegging always scores in full.</p>
        <ul>
          <li><b>Warn me</b>: you are told if points are left, not where.</li>
          <li><b>Points lost</b>: you keep only what you found, then see what you missed.</li>
          <li><b>Muggins</b>: opponents can take what you missed.</li>
        </ul>
      </Block>
      <Block title="Skunks">
        <p>Win while the loser is below 91 and it is a skunk. Below 61 is a double skunk. In a short game a skunk is below 31.</p>
      </Block>
    </Page>
  )
}

export function Install() {
  const [, tick] = useState(0)
  useEffect(() => { dismissInstallHint(); return onInstallChange(() => tick(n => n + 1)) }, [])
  const ios = isIOS()

  if (isStandalone()) return (
    <Page>
      <TopBar title="Add to home screen" back="#/profile" />
      <div className="empty"><span className="empty-icon" style={{ color: 'var(--green-hi)' }}><Icon name="check" size={30} /></span>
        <h3>Already installed</h3><p className="dim">You are using Cribbage from your home screen. Your games are kept safe.</p></div>
    </Page>
  )

  return (
    <Page>
      <TopBar title="Add to home screen" back="#/profile" />
      <p className="dim">Cribbage then opens full screen like an app and works offline. On iPhone this also stops the browser from clearing your games and friends.</p>
      {ios && <p className="dim">The home screen app keeps its own data, apart from Safari. Add it first, then set your name there. If you already have games here, save a backup in Profile and restore it in the app. To join a game from the app, type the room code.</p>}
      {canPrompt() && (
        <button className="btn primary big wide" onClick={() => promptInstall()}><Icon name="install" size={22} />Install Cribbage</button>
      )}
      <Section title={ios ? 'On this iPhone' : 'On iPhone'}>
        <ol className="steps">
          <li><span>Open this page in Safari.</span></li>
          <li><span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>Tap Share <Icon name="share" size={20} label="Share button" /> at the bottom of the screen.</span></li>
          <li><span>Scroll down and tap Add to Home Screen, then Add.</span></li>
        </ol>
      </Section>
      <Section title={!ios ? 'On this Android phone' : 'On Android'}>
        <ol className="steps">
          <li><span>Open this page in Chrome.</span></li>
          <li><span>Tap the menu with three dots at the top right.</span></li>
          <li><span>Tap Install app or Add to Home screen.</span></li>
        </ol>
      </Section>
    </Page>
  )
}
