import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ComponentType } from 'react'
import type { PlayerProfile, Players } from '../engine/types'
import { whenIdle } from './idle'
import { Avatar, Icon, Sheet } from './kit'
import { getActive, netDeps, onActiveChange, setActive } from './screens/active'
import { codeFromUrl, dateKey, friendFromUrl, getData, joinSession, openInbox, useAppData } from './screens/deps'
import { Home } from './screens/Home'
import { go } from './screens/parts'
import { TABS } from './screens/places'
import { guardStart, StartGuard } from './screens/StartGuard'
import { toast, Toaster } from './screens/toast'
import { applyUpdate, onUpdateChange, updateWaiting } from './screens/update'
import { Welcome } from './screens/Welcome'
import { isSomebody } from './screens/who'
import { isStored, syncBadges } from '../store/store'
import './screens/screens.css'
// Marks the page as wide on a tablet held sideways, before anything is drawn.
import './wide'

/**
 * Only the first screen is in the file the app starts from. Every other screen is its own small file, fetched when
 * first opened. `ahead` screens are also fetched as soon as the phone is idle, so a tap never waits for one; the rest
 * are opened now and then. The installed app has them all ready offline.
 */
const ahead: (() => Promise<unknown>)[] = []
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function screenOf<M, K extends keyof M>(load: () => Promise<M>, name: K & (M[K] extends ComponentType<any> ? K : never), early = true) {
  if (early) ahead.push(load)
  return lazy(() => load().then(m => ({ default: m[name] as ComponentType<any> }))) as unknown as M[K]
}
const game = () => import('./screens/GameRoute')
const online = () => import('./screens/Online')
const friends = () => import('./screens/Friends')
const help = () => import('./screens/Help')
const GameRoute = screenOf(game, 'GameRoute')
const NewGame = screenOf(() => import('./screens/NewGame'), 'NewGame')
const FamilyGame = screenOf(() => import('./screens/FamilyGame'), 'FamilyGame')
const Daily = screenOf(() => import('./screens/Daily'), 'Daily')
const Friends = screenOf(friends, 'Friends')
const FriendPage = screenOf(friends, 'FriendPage')
const Stats = screenOf(() => import('./screens/Stats'), 'Stats')
const Profile = screenOf(() => import('./screens/Profile'), 'Profile')
const Online = screenOf(online, 'Online')
const LobbyRoute = screenOf(online, 'LobbyRoute')
const History = screenOf(() => import('./screens/History'), 'History', false)
const Badges = screenOf(() => import('./screens/Badges'), 'Badges', false)
const League = screenOf(() => import('./screens/League'), 'League', false)
const Rules = screenOf(help, 'Rules', false)
const Install = screenOf(help, 'Install', false)
const BoardSetup = screenOf(() => import('./scoreboard/BoardSetup'), 'BoardSetup', false)
const PlayBoard = screenOf(() => import('./scoreboard/PlayBoard'), 'PlayBoard', false)
const Cup = screenOf(() => import('./screens/Cup'), 'Cup', false)
const Twelve = screenOf(() => import('./screens/Twelve'), 'Twelve', false)
const SkunkGate = screenOf(() => import('./skunk/SkunkGate'), 'SkunkGate', false)
const Escape = screenOf(() => import('./skunk/Stunk'), 'Escape', false)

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

interface Invite { from: PlayerProfile; code: string; players: Players; target: 121 | 61; reply: (accepted: boolean) => void }

export function App() {
  const data = useAppData()
  const hash = useHash()
  const session = useSyncExternalStore(onActiveChange, getActive)
  const update = useSyncExternalStore(onUpdateChange, updateWaiting)
  const [invite, setInvite] = useState<Invite | null>(null)
  // Just let out: the skunks run off over the home screen.
  const [freed, setFreed] = useState(false)
  useEffect(() => {
    if (!freed) return
    const t = setTimeout(() => setFreed(false), 4000)
    return () => clearTimeout(t)
  }, [freed])
  const [route, ...rest] = hash.split('/')
  const param = decodeURIComponent(rest.join('/'))
  const inGame = route === 'game' || route === 'lobby' || (route === 'board' && param === 'play')

  // Listen for invitations while not in a game.
  const profile = data.profile
  const turn = data.settings.turn
  // Only friends can invite, so with no friends there is nobody to listen for: no relays, and no online code loaded.
  const hasFriends = data.friends.length > 0
  useEffect(() => {
    if (!profile || !hasFriends || session || inGame) return
    const friend = (id: string) => getData().friends.find(f => f.id === id) ?? null
    // Connecting takes real work, so let the screen draw first.
    let close = () => {}
    const cancel = whenIdle(() => { close = openInbox(profile, turn, i => {
      // Nobody gets out of Cam and Bert's shop by being asked to play somewhere else.
      if (getData().skunks.stunk === null) return setInvite(i)
      i.reply(false)
      toast(`${i.from.name} asked you to play, but the smell got to them first.`)
    }, { friend }) })
    return () => { cancel(); close() }
  }, [profile, turn, hasFriends, session, inGame])

  useEffect(() => { window.scrollTo(0, 0) }, [route, param])

  // Games played before badges existed still earn them. Looking back over every game waits until the screen is drawn.
  useEffect(() => whenIdle(syncBadges), [])

  // Fetch the usual screens ahead, one at a time, each when the phone is idle.
  useEffect(() => {
    let cancel = () => {}
    const next = (i: number) => { cancel = whenIdle(() => { void ahead[i]().catch(() => {}).then(() => { if (i + 1 < ahead.length) next(i + 1) }) }) }
    next(0)
    return () => cancel()
  }, [])

  const { stunk, scene } = data.skunks
  // Nobody yet, or a player from before everybody was somebody. Never in the middle of a game.
  if (!data.profile || (!isSomebody(data.profile.avatar) && !inGame && stunk === null && scene === null)) {
    const next = hash && route !== 'welcome' ? `#/${hash}` : '#/'
    return (
      <div className="app">
        <Welcome next={next} continueText={route === 'join' ? 'Continue to the game' : route === 'add' ? 'Continue' : undefined} />
        <Toaster />
      </div>
    )
  }

  // Skunked twice over: locked in until they win their way out. The game they are playing for it, and the result on the
  // screen just now, are the only other things that show.
  if ((stunk !== null || scene !== null) && !(route === 'game' && (session || scene === null))) {
    return (
      <div className="app is-stunk">
        <Suspense fallback={null}><SkunkGate route={route} onFree={() => setFreed(true)} /></Suspense>
        <StartGuard />
        <Toaster />
      </div>
    )
  }

  let screen
  switch (route) {
    case '': case 'welcome': screen = <Home />; break
    case 'new': screen = param === 'family' || param === 'skunks' ? <FamilyGame key={param} first={param === 'skunks' ? 'camandbert' : undefined} /> : <NewGame key={param} kind={param === 'bot' ? 'bot' : 'local'} />; break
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
    case 'twelve': screen = <Twelve />; break
    case 'cup': screen = <Cup />; break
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
      <Suspense fallback={null}>{screen}</Suspense>
      {!inGame && <TabBar current={tab} dailyDot={!data.daily[dateKey(new Date())]} />}
      <Sheet open={!!invite} onClose={() => answer(false)} title="Game invitation">
        {invite && (
          <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
            <Avatar profile={invite.from} size={72} ring="var(--green)" />
            <p><b>{invite.from.name}</b> wants to play.</p>
            <p className="dim small">A game to {invite.target} points, with room for up to six players</p>
            <button className="btn primary big wide" onClick={() => answer(true)}>Join game</button>
            <button className="btn wide" onClick={() => answer(false)}>Not now</button>
          </div>
        )}
      </Sheet>
      {freed && <Suspense fallback={null}><Escape /></Suspense>}
      <StartGuard />
      <Toaster />
    </div>
  )
}
