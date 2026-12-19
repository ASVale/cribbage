import { useEffect, useState, type ReactNode } from 'react'
import { parseCards } from '../../engine/score'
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
  return (
    <Page>
      <TopBar title="How to play" back="#/profile" />
      <Block title="The aim">
        <p>Be first to move your pegs round the board to 121, or 61 in a short game. Points come from the cards you play and the hand you keep.</p>
      </Block>
      <Block title="1. Deal and throw">
        <p>The dealer shuffles: shake the phone for as long as you like, or tap the deck. With 2 players you get six cards and throw two face down to the crib. With 3 players you get five and throw one. The crib belongs to the dealer and is counted last.</p>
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
          <li>Four cards of one suit in your hand: 4, or 5 with the cut card. The crib needs all five.</li>
          <li>The jack of the cut card's suit in your hand: 1, his nobs.</li>
        </ul>
      </Block>
      <Block title="Counting by tapping">
        <p>Hands and cribs do not count themselves. You find the points, like at a real table.</p>
        <Fig cards="7S 8H 9D 2C" picked={[0, 1]} caption="Tap 7 and 8, then Score: fifteen for 2" />
        <ol>
          <li>Tap the cards of one combination. Tap again to put a card back.</li>
          <li>Press Score. A wrong choice costs nothing.</li>
          <li>Repeat for each combination, then press Done.</li>
        </ol>
        <p>Hands are counted in turn, starting after the dealer. The dealer counts their hand and then their crib, which is shown in an amber box marked Crib. The row at the top shows whose turn it is to count. When someone else counts, the cards of each combination lift as it is scored.</p>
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
