import { useEffect, useState } from 'react'
import { opponentSeat, SKUNKS_ID } from '../../ai/family'
import { deviceKV, readSaved } from '../../net/saved'
import { getData, skunkSceneSeen, wearItHome } from '../../store/store'
import { getActive, recordGame, setActive } from '../screens/active'
import { createLocalSession, useAppData } from '../screens/deps'
import { go } from '../screens/parts'
import { TABS } from '../screens/places'
import { continueGame, guardStart } from '../screens/StartGuard'
import { toast } from '../screens/toast'
import { again, first, lose, READY, READY_AGAIN, WIN, WIN_AGAIN } from './script'
import { Stage, type Choice } from './Stage'
import { refuse, Stunk } from './Stunk'

/** What to call somewhere that cannot be reached. */
const PLACES: Record<string, string> = {
  new: 'A new game', online: 'Play online', join: 'That game', lobby: 'That game', board: 'Just the board', add: 'Friends', friend: 'Friends', badges: 'Badges', league: 'The league',
  history: 'That game', twelve: 'Twelve days of cribbage', cup: 'The cup', rules: 'Help', install: 'Help',
}
const CHALLENGE = 'Challenge Cam and Bert for your freedom'
/** How the shop stands once somebody is in it. */
const LOCKED = ['in-cam', 'in-bert', 'in-me', 'reek', 'sick', 'pegged', 'has-key']

/** An unfinished game against the two of them is waiting on this phone. */
function challengeSaved(): boolean {
  const snap = getActive()?.getSnapshot()
  if (snap?.status === 'playing') return !!snap.views[snap.mySeats[0]]?.seats.some(s => s.avatar === `preset:${SKUNKS_ID}`)
  const saved = readSaved(deviceKV)
  return saved?.kind === 'local' && saved.state.phase !== 'gameOver' && saved.state.seats.some(s => s.avatar === `preset:${SKUNKS_ID}`)
}

function challenge() {
  if (challengeSaved() && continueGame()) return
  guardStart(() => {
    const { profile, skunks, settings } = getData()
    setActive(createLocalSession({
      mode: 'bot', config: { players: 2, target: 121, scoring: settings.lastConfig.scoring },
      // A step easier for each game lost to them, so nobody is locked in for good.
      seats: [{ ...profile!, kind: 'human' }, opponentSeat(SKUNKS_ID, Math.min(3, skunks.stunk?.tries ?? 0))], mySeats: [0], onRecord: recordGame,
    }))
    go('#/game')
  })
}

/** Everything the app shows while its owner is locked in Cam and Bert's shop, and the scenes on the way in and out. */
export function SkunkGate({ route, onFree }: { route: string; onFree: () => void }) {
  const { profile, skunks: { stunk, scene } } = useAppData()
  const [asking, setAsking] = useState(false)

  // Nothing else can be opened from in here, by a link or by the phone's own back button.
  useEffect(() => {
    if (route === '' || route === 'game' || route === 'welcome') return
    const name = TABS.find(t => t.path === route)?.label ?? PLACES[route]
    if (name && scene === null) refuse(name)
    location.replace('#/')
  }, [route, scene])

  if (!profile) return null
  const fight = (text: string): Choice => ({ text, go: () => { skunkSceneSeen(); setAsking(false); challenge() } })
  const look: Choice = { text: 'Let me look around', go: () => { go('#/'); setAsking(false); skunkSceneSeen() } }
  const wear: Choice[] = stunk?.wear ? [{
    text: 'Wear it home', small: 'Out now, but smelly for three games', kind: 'stinky',
    go: () => { go('#/'); wearItHome(); toast('You are out. Everybody else, hold your nose.') },
  }] : []

  if (scene === 'win' || scene === 'winAgain') {
    return <Stage key={scene} me={profile} beats={scene === 'win' ? WIN : WIN_AGAIN} marks={[...LOCKED, 'shock']} prize={scene === 'win'}
      choices={[{ text: 'Unlock the door', go: () => { go('#/'); onFree(); skunkSceneSeen() } }]} />
  }
  if (!stunk) return null
  if (scene === 'first') return <Stage key="first" me={profile} score={stunk.score} beats={first(stunk.score)} marks={[]} choices={[look]} fog />
  if (scene === 'again') return <Stage key="again" me={profile} score={stunk.score} beats={again(stunk.score, stunk.wear)} marks={[]} choices={[fight(CHALLENGE), ...wear]} fog />
  if (scene === 'lose') {
    return <Stage key={`lose${stunk.tries}`} me={profile} beats={lose(stunk.tries, stunk.skunked === true)} marks={LOCKED}
      choices={[fight('Try again'), ...wear, { ...look, kind: 'plain' }]} />
  }
  if (asking) {
    return <Stage key="ask" me={profile} beats={[]} marks={LOCKED} line={['cam', stunk.tries ? READY_AGAIN : READY]}
      choices={[fight(challengeSaved() ? 'Back to the game' : CHALLENGE), ...wear]} onBack={() => setAsking(false)} />
  }
  return <Stunk onPlay={() => setAsking(true)} />
}
