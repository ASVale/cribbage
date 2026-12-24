import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from 'react'
import type { BotLevel, GameConfig } from '../../engine/types'
import type { GameSession, SessionError } from '../../net/types'
import { Avatar, Icon, Sheet } from '../kit'
import { dropActive, getActive, netDeps, onActiveChange, setActive } from './active'
import { ConfigFields, LEVELS, PairsField } from './ConfigFields'
import { Lineup, SeatingNote, type LineupSlot } from './Lineup'
import { mixSwaps, pairsOutcome, rowNote, takenPlaces } from './pairing'
import { getData, hostSession, joinSession, joinUrl, normalizeCode, resumeSaved, sendInvite, updateSettings, useAppData } from './deps'
import { ArtOnline, go, Page, TopBar } from './parts'
import { Qr } from './Qr'
import { guardStart } from './StartGuard'
import { deviceKV, discardIf } from '../../net/saved'
import { shareOrCopy, toast } from './toast'

export const ERROR_TEXT: Record<SessionError, { title: string; text: string }> = {
  'no-host': { title: 'No room with that code', text: 'Check the letters, or ask the host to open the room again.' },
  blocked: { title: 'Could not connect', text: 'Your networks would not connect directly. Try putting both phones on Wi-Fi.' },
  full: { title: 'That room is full', text: 'Ask the host to free a seat, then try again.' },
  started: { title: 'That game has started', text: 'Ask the host to make a new room and send you the code.' },
  version: { title: 'Different app versions', text: 'Close and reopen the app on both phones so you have the same version, then try again.' },
  kicked: { title: 'Removed from the room', text: 'The host took you out of this room. If that was a mistake, try again.' },
  'host-left': { title: 'The host left', text: 'The room has closed. Start your own room or join another.' },
  taken: { title: 'Already in this game', text: 'You are already in this game on another phone. Carry on there, or ask the host to free your seat.' },
  offline: { title: 'You are offline', text: 'Check that this phone has Wi-Fi or mobile data, then try again.' },
  'other-tab': { title: 'Open in another tab', text: 'This game is already open in another tab or window on this phone. Carry on there, or close it and try again.' },
}

/**
 * A room always has room for six. The host starts when two to six are in, so nobody has to choose a number of players
 * before anyone has turned up. Whatever is passed keeps its pairs; only the size is the room's.
 */
const roomConfig = (c: GameConfig): GameConfig => ({ ...c, players: 6 })
/** After these a guest can simply ask again: the room is still there, or may be by now. */
const RETRY: SessionError[] = ['full', 'kicked', 'no-host', 'blocked', 'offline']

/** Friend to invite once the new room is open. Set by the friends screen. */
let pendingInvite: string | null = null
export function challenge(friendId: string) {
  guardStart(() => {
    pendingInvite = friendId
    setActive(hostSession(netDeps(), roomConfig(getData().settings.lastConfig)))
    go('#/lobby')
  })
}

/**
 * After a failed rejoin where the room is gone (nobody answers, or the host left), a guest's save can never be
 * continued, so it is dropped when the player goes back.
 */
export function dropDeadGuestSave(s: { isHost: boolean; status: string; error: SessionError | null; code: string | null }) {
  if (s.isHost || s.status !== 'failed' || (s.error !== 'no-host' && s.error !== 'host-left') || !s.code) return
  discardIf(deviceKV, x => x.kind === 'guest' && x.code === s.code)
}

/** Room code, read letter by letter by screen readers (the label needs a role to be read). */
function RoomCode({ code, style }: { code: string; style?: CSSProperties }) {
  return (
    <div className="room-code" style={style} role="img" aria-label={`Room code ${code.split('').join(' ')}`}>
      {code.split('').map((ch, i) => <span key={i} aria-hidden>{ch}</span>)}
    </div>
  )
}

export function Online({ joinCode }: { joinCode?: string }) {
  const data = useAppData()
  const [code, setCode] = useState(joinCode ?? '')
  const [error, setError] = useState('')

  const join = (raw: string) => {
    const c = normalizeCode(raw)
    if (!c) { setError('A room code is 5 letters, like KTRBW.'); return }
    guardStart(() => {
      setActive(joinSession(netDeps(), c))
      go('#/lobby')
    }, c)
  }
  const create = () => guardStart(() => {
    setActive(hostSession(netDeps(), roomConfig(data.settings.lastConfig)))
    go('#/lobby')
  })
  const submit = (e: FormEvent) => { e.preventDefault(); join(code) }

  const auto = useRef('')
  useEffect(() => {
    if (!joinCode || auto.current === joinCode) return
    auto.current = joinCode
    join(joinCode)
  }, [joinCode]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Page className="is-two">
      <TopBar title="Play online" back="#/" />
      {/* On a wide screen: start a room on the left, join one on the right. */}
      <div className="cols">
      <div className="col">
      <div className="panel stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        <span className="mode-art" style={{ width: 72, height: 72 }}><ArtOnline /></span>
        <h2>Start a room</h2>
        <p className="dim">You host. Friends join with the code, a link or the QR code.</p>
        <button className="btn primary big wide" onClick={create}>Create a room</button>
      </div>
      </div>
      <div className="col">
      <form className="panel stack" onSubmit={submit} noValidate>
        <h2>Join a room</h2>
        <label className="field-label" htmlFor="code" style={{ marginBottom: -4 }}>Room code</label>
        <input
          id="code" className="field code-input" value={code} maxLength={8} autoCapitalize="characters" autoComplete="off"
          autoCorrect="off" spellCheck={false} placeholder="KTRBW" inputMode="text" enterKeyHint="go"
          onChange={e => { setCode(e.target.value.toUpperCase()); setError('') }} aria-describedby="code-err"
        />
        <p id="code-err" className={error ? 'field-error' : 'dim small'}>{error || 'Ask the host for the 5 letters on their screen.'}</p>
        <button className="btn primary wide" type="submit" disabled={code.trim().length < 5}>Join</button>
      </form>
      </div>
      </div>
      <p className="dim small" style={{ textAlign: 'center' }}>Phones connect directly. Nothing is stored on a server.</p>
    </Page>
  )
}

function useSession(session: GameSession) {
  return useSyncExternalStore(session.subscribe, session.getSnapshot)
}

export function LobbyRoute() {
  const session = useSyncExternalStore(onActiveChange, getActive)
  // Opened without a session (a reload): try the saved room once. A session that ends later goes back to Online.
  const [tried, setTried] = useState(() => getActive() !== null)
  useEffect(() => {
    if (session) return
    if (tried) { go('#/online'); return }
    setTried(true)
    const s = resumeSaved(netDeps())
    if (s) setActive(s)
    else go('#/online')
  }, [session, tried])
  return session ? <Lobby session={session} /> : null
}

function Lobby({ session }: { session: GameSession }) {
  const snap = useSession(session)
  const data = useAppData()
  const [botSeat, setBotSeat] = useState<number | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [noAnswer, setNoAnswer] = useState<string | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const invited = useRef(false)
  const lobby = snap.lobby
  const me = snap.mySeats[0] ?? 0

  useEffect(() => { if (snap.status === 'playing' || snap.status === 'finished') go('#/game') }, [snap.status])

  const invite = async (friendId: string) => {
    if (!lobby) return
    const friend = data.friends.find(f => f.id === friendId)
    toast(`Invitation sent to ${friend?.name ?? 'your friend'}`)
    const answer = await sendInvite(netDeps(), friendId, snap.code ?? lobby.code, lobby.config)
    if (answer === 'declined') toast(`${friend?.name ?? 'Your friend'} said not now`)
    if (answer === 'no-answer') setNoAnswer(friend?.name ?? 'Your friend')
    if (answer === 'accepted') toast(`${friend?.name ?? 'Your friend'} is on the way`)
  }
  useEffect(() => {
    if (snap.status !== 'lobby' || !snap.isHost || invited.current || !pendingInvite) return
    invited.current = true
    const id = pendingInvite
    pendingInvite = null
    invite(id)
  }, [snap.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const leave = () => { setActive(null); go('#/online') }

  // A room saved by an older version may have two seats only: open the third.
  useEffect(() => {
    if (snap.isHost && snap.status === 'lobby' && lobby && lobby.config.players < 6) session.setConfig(roomConfig(lobby.config))
  }, [snap.isHost, snap.status, lobby, session])

  if (snap.status === 'failed') {
    const e = ERROR_TEXT[snap.error ?? 'offline']
    const back = () => { dropDeadGuestSave(snap); dropActive() }
    // Asking again goes straight back to the same room, with nothing to type.
    const again = !snap.isHost && snap.code && snap.error && RETRY.includes(snap.error) ? snap.code : null
    const retry = () => {
      back()
      if (again) setActive(joinSession(netDeps(), again))
      else go('#/online')
    }
    return (
      <Page>
        <TopBar title="Play online" back="#/online" />
        <div className="empty" role="alert">
          <span className="empty-icon" style={{ color: '#ff8a7f' }}><Icon name={snap.error === 'blocked' || snap.error === 'offline' ? 'wifi' : 'info'} size={30} /></span>
          <h3>{e.title}</h3>
          <p className="dim">{e.text}</p>
          <button className="btn primary wide" onClick={retry}>Try again</button>
          <a className="btn ghost wide" href="#/" onClick={back}>Back home</a>
        </div>
      </Page>
    )
  }

  if (!lobby || snap.status === 'connecting') {
    return (
      <Page>
        <TopBar title="Play online" back="#/online" />
        <div className="empty">
          <span className="spinner" style={{ width: 36, height: 36, borderWidth: 4 }} />
          <h3>{snap.isHost ? 'Opening the room' : 'Looking for the host'}</h3>
          {snap.code && <RoomCode code={snap.code} style={{ fontSize: 24 }} />}
          <p className="dim">{snap.isHost ? 'This takes a few seconds.' : 'Keep this screen open. It can take up to half a minute.'}</p>
          <button className="btn wide" onClick={leave}>Cancel</button>
        </div>
      </Page>
    )
  }

  const code = snap.code ?? lobby.code
  const url = joinUrl(code)
  const here = takenPlaces(lobby.seats).length
  const allReady = lobby.ready.every((r, i) => r || !lobby.seats[i])
  const lost = lobby.seats.find((s, i) => i !== 0 && s?.kind === 'human' && snap.links[i] === 'lost')
  const share = () => shareOrCopy({ title: 'Cribbage', text: `Join my cribbage game. Code ${code}.`, url })

  // Pairs are made from the places that are taken, in order, so that is the order drawn here.
  const taken = takenPlaces(lobby.seats)
  const people = taken.map(i => lobby.seats[i]!)
  const showPairs = !!lobby.config.pairs && here >= 4
  const open = lobby.seats.findIndex(x => !x)
  const room = lobby.seats.length - here
  const names = people.map(x => x.name)
  const slots: LineupSlot[] = taken.map((place, j) => {
    const s = lobby.seats[place]!
    const base = place === 0 ? 'Host' : s.kind === 'bot' ? `Computer, ${s.botLevel}` : snap.links[place] === 'lost' ? 'Reconnecting' : 'Joined'
    const note = showPairs ? rowNote({ i: j, n: here, pairs: true, kind: 'local', meAt: taken.indexOf(me), names }) : undefined
    return {
      key: s.id, person: s, mine: place === me, fixed: place === 0,
      title: place === me ? `${s.name} (you)` : undefined,
      sub: note && note !== 'You' && note !== 'Computer' ? note : base,
      chip: lobby.ready[place] ? <span className="chip good who-chip">Ready</span> : <span className="chip who-chip">Waiting</span>,
      actions: snap.isHost && place !== 0
        ? <button className="icon-btn" onClick={() => session.removeSeat(place)} aria-label={`Remove ${s.name}`}><Icon name="close" size={20} /></button> : undefined,
    }
  })
  const choosePairs = (pairs: boolean) => {
    session.setConfig(roomConfig({ ...lobby.config, pairs }))
    updateSettings({ lastConfig: { ...data.settings.lastConfig, pairs } })
    setPicked(null)
  }
  const tap = (j: number) => {
    if (picked === null) setPicked(j)
    else if (picked === j) setPicked(null)
    else { session.swapSeats(taken[picked], taken[j]); setPicked(null) }
  }
  const mix = () => { for (const [x, y] of mixSwaps(taken)) session.swapSeats(x, y); setPicked(null) }

  return (
    <Page className="is-two">
      <TopBar title={snap.isHost ? 'Your room' : 'Room'} back="#/online" right={
        <button className="icon-btn" onClick={leave} aria-label="Leave the room"><Icon name="close" /></button>} />
      {snap.status === 'reconnecting' && <div className="note bad" role="status"><Icon name="wifi" size={20} />Lost the host. Reconnecting.</div>}

      {/* On a wide screen: the code to share on the left, who is here and Start on the right. */}
      <div className="cols">
      <div className="col">
      <div className="panel stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        <p className="dim small">Room code</p>
        <RoomCode code={code} />
        <Qr text={url} label="QR code with the room link" />
        <div className="row" style={{ width: '100%' }}>
          <button className="btn grow" onClick={share}><Icon name="share" size={20} />Share link</button>
          {snap.isHost && data.friends.length > 0 &&
            <button className="btn grow" onClick={() => setInviteOpen(true)}><Icon name="user_plus" size={20} />Invite</button>}
        </div>
      </div>
      </div>

      <div className="col">
      <section className="stack" style={{ gap: 'var(--s2)' }} aria-label="Players">
        <h2 className="field-label" style={{ marginBottom: 0 }}>Players</h2>
        {snap.isHost && <PairsField always players={here} pairs={!!lobby.config.pairs} onChange={choosePairs} />}
        {showPairs && <>
          <SeatingNote count={here} />
          {snap.isHost ? (
            <div className="who-tools">
              <p className="dim small grow" aria-live="polite">
                {picked !== null ? `Now tap who ${people[picked]?.name ?? 'they'} swaps places with.` : 'Tap one player, then another, to swap them.'}
              </p>
              <button className="btn who-mix" onClick={mix}>Mix the pairs</button>
            </div>
          ) : <p className="dim small">The host chooses the pairs.</p>}
        </>}
        <Lineup slots={slots} pairs={showPairs} picked={picked} onTap={snap.isHost && showPairs ? tap : undefined} />
        {open >= 0 && (
          <div className="who-row open who-room">
            <div className="who-line">
              <span className="who-main">
                <span className="avatar-photo who-empty" style={{ width: 40, height: 40 }}><Icon name="plus" /></span>
                <span className="grow who-text">
                  <span className="row-title dim">{room === 1 ? 'Room for 1 more' : `Room for ${room} more`}</span>
                  <span className="row-sub">{here < 2 ? 'Waiting for a player' : snap.isHost ? 'Share the code, or add a computer' : 'Waiting for more players'}</span>
                </span>
              </span>
              {snap.isHost && <button className="btn who-add" onClick={() => setBotSeat(open)}><Icon name="bot" size={20} />Computer</button>}
            </div>
          </div>
        )}
      </section>

      {snap.isHost ? (
        <>
          <details className="panel">
            <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontWeight: 800 }}>
              Game settings · {lobby.config.target} points, {lobby.config.scoring === 'warn' ? 'warn me' : lobby.config.scoring === 'lost' ? 'points lost' : 'muggins'}
            </summary>
            <div style={{ paddingTop: 'var(--s3)' }}>
              <ConfigFields twoOnly config={lobby.config} onChange={c => {
                session.setConfig(roomConfig({ ...c, pairs: lobby.config.pairs, players: lobby.config.players }))
                updateSettings({ lastConfig: { ...data.settings.lastConfig, target: c.target, scoring: c.scoring } })
              }} />
            </div>
          </details>
          <button className="btn primary big wide" disabled={here < 2 || !allReady || !!lost} onClick={() => session.start()} aria-describedby="start-why">
            {here < 2 ? 'Start game' : `Start with ${here} players`}
          </button>
          <p id="start-why" className="dim small" style={{ textAlign: 'center', marginTop: -8 }}>
            {here < 2 ? 'Waiting for someone to join. Share the code or the link.' : lost ? `Waiting for ${lost.name} to reconnect.` : !allReady ? 'Waiting for everyone to be ready.'
              : room > 0 ? 'Start now, or wait for more players.' : 'Everyone is here.'}
          </p>
          {showPairs && <p className="small pairs-outcome" style={{ textAlign: 'center', marginTop: -8 }}>{pairsOutcome(here)}</p>}
        </>
      ) : (
        <>
          <p className="dim small" style={{ textAlign: 'center' }}>
            Up to 6 players · {lobby.config.target} points · {lobby.config.scoring === 'warn' ? 'Warn me' : lobby.config.scoring === 'lost' ? 'Points lost' : 'Muggins'}{showPairs ? ' · In pairs' : ''}
          </p>
          <button className={`btn big wide${lobby.ready[me] ? '' : ' primary'}`} onClick={() => session.setReady(!lobby.ready[me])}>
            {lobby.ready[me] ? 'Not ready yet' : "I'm ready"}
          </button>
          <p className="dim small" style={{ textAlign: 'center', marginTop: -8 }}>The host starts the game.</p>
        </>
      )}
      </div>
      </div>

      <Sheet open={botSeat !== null} onClose={() => setBotSeat(null)} title="Add the computer">
        <div className="list">
          {LEVELS.map(l => (
            <button key={l.value} className="list-row" onClick={() => { session.addBot(botSeat!, l.value as BotLevel); setBotSeat(null) }}>
              <span className="row-icon"><Icon name="bot" /></span>
              <span className="grow"><span className="row-title">{l.label}</span><span className="row-sub">{l.hint}</span></span>
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a friend">
        <p className="dim small" style={{ marginBottom: 'var(--s3)' }}>They get the invitation if the app is open on their phone.</p>
        <div className="list">
          {data.friends.map(f => (
            <button key={f.id} className="list-row" onClick={() => { setInviteOpen(false); invite(f.id) }}>
              <Avatar profile={f} size={40} /><span className="grow row-title">{f.name}</span><Icon name="forward" size={18} />
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={noAnswer !== null} onClose={() => setNoAnswer(null)} title="No answer">
        <div className="stack">
          <p className="dim">{noAnswer} does not have the app open right now. Send them the link instead.</p>
          <button className="btn primary wide" onClick={() => { setNoAnswer(null); share() }}><Icon name="share" size={20} />Share link</button>
        </div>
      </Sheet>
    </Page>
  )
}
