import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import type { PlayerProfile } from '../engine/types'
import { whenIdle } from './idle'
import { Avatar, Icon, Sheet, type IconName } from './kit'
import { getActive, netDeps, onActiveChange, setActive } from './screens/active'
import { BoardSetup } from './scoreboard/BoardSetup'
import { PlayBoard } from './scoreboard/PlayBoard'
import { Badges } from './screens/Badges'
import { Daily } from './screens/Daily'
import { FamilyGame } from './screens/FamilyGame'
import { codeFromUrl, dateKey, friendFromUrl, getData, joinSession, openInbox, useAppData } from './screens/deps'
import { FriendPage, Friends } from './screens/Friends'
import { GameRoute } from './screens/GameRoute'
import { Install, Rules } from './screens/Help'
import { League } from './screens/League'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { NewGame } from './screens/NewGame'
import { LobbyRoute, Online } from './screens/Online'
import { go } from './screens/parts'
import { Profile } from './screens/Profile'
import { guardStart, StartGuard } from './screens/StartGuard'
import { Stats } from './screens/Stats'
import { Toaster } from './screens/toast'
import { applyUpdate, onUpdateChange, updateWaiting } from './screens/update'
import { Welcome } from './screens/Welcome'
import { isStored, syncBadges } from '../store/store'
import './screens/screens.css'

// Opened now and then, so they are fetched when first opened. The installed app has them ready offline.
const Cup = lazy(() => import('./screens/Cup').then(m => ({ default: m.Cup })))
const Twelve = lazy(() => import('./screens/Twelve').then(m => ({ default: m.Twelve })))

const readHash = () => location.hash.replace(/^#\/?/, '')
function useHash() {
  return useSyncExternalStore(
    f => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) },
    readHash,
  )
}

/** Turn a room link (<page>#join=CODE) into the join route. Runs at start and on every hash change. */
export function routeIncomingLink() {
  const code = codeFromUrl(location.href)
  if (code) history.replaceState(null, '', `${location.pathname}${location.search}#/join/${code}`)
}

const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '', label: 'Home', icon: 'home' },
  { path: 'daily', label: 'Daily', icon: 'daily' },
  { path: 'friends', label: 'Friends', icon: 'friends' },
  { path: 'stats', label: 'Stats', icon: 'stats' },
  { path: 'profile', label: 'Profile', icon: 'profile' },
]
const TAB_OF: Record<string, string> = { badges: 'stats', league: 'friends', twelve: '', cup: '', new: '', board: '', online: '', join: '', history: 'stats', friend: 'friends', add: 'friends', rules: 'profile', install: 'profile' }

function TabBar({ current, dailyDot }: { current: string; dailyDot: boolean }) {
  return (
    <nav className="tabs" aria-label="Main">
      <ul>
        {TABS.map(t => (
          <li key={t.path}>
            <a href={`#/${t.path}`} aria-current={current === t.path ? 'page' : undefined}>
              <Icon name={t.icon} size={26} />
              {t.label}
              {t.path === 'daily' && dailyDot && <><span className="tab-dot" aria-hidden /><span className="visually-hidden">, not played today</span></>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

interface Invite { from: PlayerProfile; code: string; players: 2 | 3; target: 121 | 61; reply: (accepted: boolean) => void }

export function App() {
  const data = useAppData()
  const hash = useHash()
  const session = useSyncExternalStore(onActiveChange, getActive)
  const update = useSyncExternalStore(onUpdateChange, updateWaiting)
  const [invite, setInvite] = useState<Invite | null>(null)
  const [route, ...rest] = hash.split('/')
  const param = decodeURIComponent(rest.join('/'))
  const inGame = route === 'game' || route === 'lobby' || (route === 'board' && param === 'play')

  // Listen for invitations while not in a game.
  const profile = data.profile
  const turn = data.settings.turn
  useEffect(() => {
    if (!profile || session || inGame) return
    const friend = (id: string) => getData().friends.find(f => f.id === id) ?? null
    // Connecting takes real work, so let the screen draw first.
    let close = () => {}
    const cancel = whenIdle(() => { close = openInbox(profile, turn, i => setInvite(i), { friend }) })
    return () => { cancel(); close() }
  }, [profile, turn, session, inGame])

  useEffect(() => { window.scrollTo(0, 0) }, [route, param])

  // Games played before badges existed still earn them. Looking back over every game waits until the screen is drawn.
  useEffect(() => whenIdle(syncBadges), [])

  if (!data.profile) {
    const next = hash && route !== 'welcome' ? `#/${hash}` : '#/'
    return (
      <div className="app">
        <Welcome next={next} continueText={route === 'join' ? 'Continue to the game' : route === 'add' ? 'Continue' : undefined} />
        <Toaster />
      </div>
    )
  }

  let screen
  switch (route) {
    case '': case 'welcome': screen = <Home />; break
    case 'new': screen = param === 'family' ? <FamilyGame /> : <NewGame key={param} kind={param === 'bot' ? 'bot' : 'local'} />; break
    case 'online': screen = <Online />; break
    case 'join': screen = <Online key={param} joinCode={param} />; break
    case 'lobby': screen = <LobbyRoute />; break
    case 'game': screen = <GameRoute />; break
    case 'board': screen = param === 'play' ? <PlayBoard /> : <BoardSetup />; break
    case 'daily': screen = <Daily key={param} date={param || undefined} />; break
    case 'friends': screen = <Friends />; break
    case 'add': screen = <Friends key={param} adding={friendFromUrl(location.href)} />; break
    case 'friend': screen = <FriendPage id={param} />; break
    case 'stats': screen = <Stats />; break
    case 'badges': screen = <Badges />; break
    case 'league': screen = <League />; break
    case 'twelve': screen = <Suspense fallback={null}><Twelve /></Suspense>; break
    case 'cup': screen = <Suspense fallback={null}><Cup /></Suspense>; break
    case 'history': screen = <History id={param} />; break
    case 'profile': screen = <Profile />; break
    case 'rules': screen = <Rules />; break
    case 'install': screen = <Install />; break
    default: screen = <Home />
  }
  const tab = TAB_OF[route] ?? route

  const answer = (accepted: boolean) => {
    if (!invite) return
    invite.reply(accepted)
    setInvite(null)
    if (accepted) {
      const code = invite.code
      guardStart(() => {
        setActive(joinSession(netDeps(), code))
        go('#/lobby')
      }, code)
    }
  }

  return (
    <div className={`app${inGame ? '' : ' has-tabs'}`}>
      {!inGame && !isStored() && (
        <div className="note bad app-note" role="status">
          <Icon name="info" size={20} />
          <span>This phone is not saving your games. They will be lost when the app closes.</span>
        </div>
      )}
      {!inGame && update && (
        <div className="note app-note" role="status">
          <Icon name="install" size={20} />
          <span className="grow">Update ready</span>
          <button className="link-btn" onClick={applyUpdate}>Update now</button>
        </div>
      )}
      {screen}
      {!inGame && <TabBar current={tab} dailyDot={!data.daily[dateKey(new Date())]} />}
      <Sheet open={!!invite} onClose={() => answer(false)} title="Game invitation">
        {invite && (
          <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
            <Avatar profile={invite.from} size={72} ring="var(--green)" />
            <p><b>{invite.from.name}</b> wants to play.</p>
            <p className="dim small">{invite.players} players · {invite.target} points</p>
            <button className="btn primary big wide" onClick={() => answer(true)}>Join game</button>
            <button className="btn wide" onClick={() => answer(false)}>Not now</button>
          </div>
        )}
      </Sheet>
      <StartGuard />
      <Toaster />
    </div>
  )
}
