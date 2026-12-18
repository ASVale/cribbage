import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SeatInfo } from '../../engine/types'
import {
  champion, clearResult, dependents, dropCup, gameCount, keepCup, loadCup, markSeen, matchFromBoard, matchFromRecord, MAX_CUP_PLAYERS,
  MIN_CUP_PLAYERS, newCup, nextMatch, setResult, standings,
  type Cup as CupData, type CupFormat, type CupMatch, type CupPlayer,
} from '../../store/cup'
import { useFestive } from '../festive'
import { Avatar, Icon, STARTER_AVATARS, Sheet } from '../kit'
import { keepBoard, loadBoard, MAX_PLAYER_NAME, newBoard, started, winnerOf } from '../scoreboard/model'
import { recordGame, setActive } from './active'
import { createLocalSession, nameError, useAppData } from './deps'
import { go, Page, Section, Segmented, TopBar } from './parts'
import { guardStart } from './StartGuard'
import { toast } from './toast'
import { Trophy } from './Trophy'
import './league.css'
import './cup.css'

type Skunk = 0 | 1 | 2
const SKUNK_WORD = ['', ', skunk', ', double skunk'] as const
const sameName = (x: string, y: string) => x.trim().toLowerCase() === y.trim().toLowerCase()
const gameNo = (cup: CupData, id: string) => cup.matches.findIndex(m => m.id === id) + 1

function roundName(cup: CupData, round: number) {
  const last = Math.max(...cup.matches.map(m => m.round))
  const many = cup.matches.filter(m => m.round === round).length > 1
  if (cup.format === 'league') return round === 1 ? 'Group games' : 'Final'
  if (round === last) return 'Final'
  if (round === last - 1) return many ? 'Semi-finals' : 'Semi-final'
  if (round === last - 2) return many ? 'Quarter-finals' : 'Quarter-final'
  return `Round ${round}`
}

/** A place in a game: the player, or where they will come from. */
function placeName(cup: CupData, m: CupMatch, side: 0 | 1) {
  const p = side === 0 ? m.a : m.b
  if (p !== null) return cup.players[p].name
  const from = m.from?.[side]
  return from ? `Winner of game ${gameNo(cup, from)}` : 'To be decided'
}

/** Both places of a game. While neither is decided it is said in one short piece, so it fits a small phone. */
function pairName(cup: CupData, m: CupMatch) {
  const [a, b] = m.from ?? ['', '']
  if (m.a === null && m.b === null && a && b) return `Winners of games ${gameNo(cup, a)} and ${gameNo(cup, b)}`
  return `${placeName(cup, m, 0)} v ${placeName(cup, m, 1)}`
}

/** A family tournament: everyone on one phone, results picked up from games played here or typed in. */
export function Cup() {
  const festive = useFestive()
  const title = festive ? 'Christmas Cup' : 'Family cup'
  const { records } = useAppData()
  const [cup, setCup] = useState(loadCup)
  const latest = useRef(cup)

  const save = useCallback((c: CupData | null) => {
    latest.current = c
    if (c) keepCup(c)
    else dropCup()
    setCup(c)
  }, [])

  // Results from games played on this phone or on the board, picked up whenever the saved games change.
  useEffect(() => {
    const start = latest.current
    if (!start || start.finishedAt !== null) return
    let c = start
    const added: string[] = []
    const note = (winner: number, matchId: string) => {
      const m = c.matches.find(x => x.id === matchId)!
      const loser = m.a === winner ? m.b! : m.a!
      added.push(`Result added: ${c.players[winner].name} beat ${c.players[loser].name}`)
    }
    for (const r of [...records].sort((x, y) => x.endedAt - y.endedAt)) {
      const hit = matchFromRecord(c, r)
      if (!hit) continue
      c = markSeen(setResult(c, hit.matchId, hit.winner, hit.skunk, r.endedAt), r.id)
      note(hit.winner, hit.matchId)
    }
    const board = loadBoard()
    const fromBoard = board && matchFromBoard(c, board)
    if (fromBoard) {
      c = { ...setResult(c, fromBoard.matchId, fromBoard.winner, fromBoard.skunk, Date.now()), seenBoard: fromBoard.mark }
      note(fromBoard.winner, fromBoard.matchId)
    }
    if (c === start) return
    save(c)
    toast(added.length === 1 ? added[0] : `${added.length} results added`)
  }, [records, cup?.id, save])

  return (
    <Page className="cup-page">
      <TopBar title={title} back="#/" />
      {!cup
        ? <CupSetup onStart={save} />
        : cup.finishedAt !== null && champion(cup) !== null
          ? <CupDone cup={cup} title={title} onNew={() => save(null)} onChange={save} />
          : <CupRunning cup={cup} onChange={save} />}
    </Page>
  )
}

// ---- Set-up

function CupSetup({ onStart }: { onStart: (c: CupData) => void }) {
  const { profile, friends, settings } = useAppData()
  const me: CupPlayer = { id: profile!.id, name: profile!.name, avatar: profile!.avatar }
  const [people, setPeople] = useState<CupPlayer[]>([me])
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)
  const [format, setFormat] = useState<CupFormat | null>(null)
  const [target, setTarget] = useState<121 | 61>(settings.lastConfig.target)
  const n = people.length
  const full = n >= MAX_CUP_PLAYERS
  const shownFormat: CupFormat = format ?? (n <= 4 ? 'league' : 'knockout')

  const taken = (who: string) => people.some(p => sameName(p.name, who))
  const typed = name.trim()
  const error = nameError(typed) ?? ([...typed].length > MAX_PLAYER_NAME ? `Use 2 to ${MAX_PLAYER_NAME} characters.` : null)
    ?? (taken(typed) ? 'That name is already in the cup.' : null)
  const freeAvatar = () => {
    const used = new Set(people.map(p => p.avatar))
    const pick = STARTER_AVATARS.find(a => !used.has(`preset:${a.id}`)) ?? STARTER_AVATARS[n % STARTER_AVATARS.length]
    return `preset:${pick.id}`
  }
  const freeId = () => {
    let i = 1
    while (people.some(p => p.id === `cup-${i}`)) i++
    return `cup-${i}`
  }
  const add = () => {
    setTried(true)
    if (error || full) return
    setPeople(p => [...p, { id: freeId(), name: typed, avatar: freeAvatar() }])
    setName('')
    setTried(false)
  }
  const addFriend = (f: CupPlayer) => { if (!full) setPeople(p => [...p, { id: f.id, name: f.name.trim(), avatar: f.avatar }]) }
  const remove = (id: string) => setPeople(p => p.filter(x => x.id !== id))
  const extra = friends.filter(f => !people.some(p => p.id === f.id || sameName(p.name, f.name)))

  const formats = (['league', 'knockout'] as const).map(value => ({
    value,
    label: value === 'league' ? 'League' : 'Knockout',
    hint: n < MIN_CUP_PLAYERS ? undefined : value === 'league'
      ? `Everyone plays everyone, then a final. ${gameCount(n, 'league')} games.`
      : `Lose and you are out. ${gameCount(n, 'knockout')} games.`,
  }))

  return (
    <>
      <p className="dim">Three to eight players. The phone draws the games, keeps the score and crowns a winner.</p>

      <section className="stack cup-gap" aria-labelledby="cup-players">
        <h2 id="cup-players" className="field-label cup-flush">Players, {n} of {MAX_CUP_PLAYERS}</h2>
        <ul className="list cup-list">
          {people.map(p => (
            <li key={p.id} className="list-row cup-person">
              <Avatar profile={p} size={36} />
              <span className="grow row-title">{p.id === me.id ? `${p.name} (you)` : p.name}</span>
              {p.id !== me.id && (
                <button className="icon-btn" aria-label={`Remove ${p.name}`} onClick={() => remove(p.id)}><Icon name="close" size={20} /></button>
              )}
            </li>
          ))}
        </ul>
        {!full && (
          <>
            <div className="row">
              <input className="field grow" placeholder="Name" value={name} maxLength={MAX_PLAYER_NAME} aria-label="Player name"
                onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add() }} />
              <button className="btn primary" onClick={add}>Add</button>
            </div>
            {tried && error && <p className="field-error" role="alert">{error}</p>}
            {extra.length > 0 && (
              <div className="cup-friends" aria-label="Add a friend">
                {extra.map(f => (
                  <button key={f.id} className="cup-chip" onClick={() => addFriend(f)}>
                    <Avatar profile={f} size={28} />
                    <span className="cup-chip-name">{f.name}</span>
                    <Icon name="plus" size={16} />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <Segmented<CupFormat> label="How it works" value={shownFormat} onChange={setFormat} options={formats} hints />
      <Segmented<121 | 61> label="Game length" value={target} onChange={setTarget}
        options={[{ value: 121, label: '121 points' }, { value: 61, label: '61 points' }]} />

      {n < MIN_CUP_PLAYERS && <p className="dim small">Add at least {MIN_CUP_PLAYERS - n} more.</p>}
      <button className="btn primary big wide" disabled={n < MIN_CUP_PLAYERS}
        onClick={() => onStart(newCup({ players: people, format: shownFormat, target, now: Date.now() }))}>
        Draw the fixtures
      </button>
    </>
  )
}

// ---- Running

function CupRunning({ cup, onChange }: { cup: CupData; onChange: (c: CupData | null) => void }) {
  const { profile, settings } = useAppData()
  const festive = useFestive()
  const myId = profile?.id ?? ''
  const next = nextMatch(cup)
  const [editing, setEditing] = useState<string | null>(null)
  const [stopping, setStopping] = useState(false)
  const open = cup.matches.find(m => m.id === editing) ?? null

  const playHere = (m: CupMatch) => guardStart(() => {
    const seats: SeatInfo[] = [m.a!, m.b!].map(i => {
      const p = cup.players[i]
      return p.id === myId ? { ...profile!, kind: 'human' as const } : { id: p.id, name: p.name, avatar: p.avatar, kind: 'human' as const }
    })
    const mine = seats.findIndex(s => s.id === myId)
    const config = { players: 2 as const, target: cup.target, scoring: settings.lastConfig.scoring }
    setActive(createLocalSession({ mode: 'local', config, seats, mySeats: [mine, 1 - mine], onRecord: recordGame }))
    go('#/game')
  })
  const [boardFor, setBoardFor] = useState<CupMatch | null>(null)
  const toBoard = (m: CupMatch, replace = false) => {
    const names = [cup.players[m.a!], cup.players[m.b!]].map(p => p.name.trim().slice(0, MAX_PLAYER_NAME))
    // A board game already under way: carry on if it is this one, and ask before replacing somebody else's.
    const going = loadBoard()
    if (going && started(going) && winnerOf(going) === null && !replace) {
      const same = going.players.length === 2 && going.players.every((p, i) => p.name.trim().toLowerCase() === names[i].toLowerCase())
      if (same) { go('#/board/play'); return }
      setBoardFor(m)
      return
    }
    keepBoard(newBoard({
      target: cup.target, style: festive ? 'jumper' : settings.board,
      players: [{ name: names[0], colour: 'red' }, { name: names[1], colour: 'blue' }],
    }))
    go('#/board/play')
  }

  return (
    <>
      {next && (
        <section className="panel stack cup-next" aria-labelledby="cup-next-h">
          <h2 id="cup-next-h" className="field-label cup-flush">Next game, {roundName(cup, next.round).toLowerCase()}</h2>
          <div className="cup-versus">
            <Player p={cup.players[next.a!]} />
            <span className="cup-v" aria-label="against">v</span>
            <Player p={cup.players[next.b!]} />
          </div>
          {[next.a, next.b].some(i => cup.players[i!].id === myId) && (
            <button className="btn primary wide" onClick={() => playHere(next)}>Play on this phone</button>
          )}
          <div className="cup-two">
            <button className="btn" onClick={() => toBoard(next)}>Use the board</button>
            <button className="btn" onClick={() => setEditing(next.id)}>Enter the result</button>
          </div>
        </section>
      )}

      {cup.format === 'league' && <Section title="Table"><CupTable cup={cup} myId={myId} /></Section>}
      <Fixtures cup={cup} onPick={setEditing} />
      <p className="dim small cup-note">
        {cup.format === 'league' ? '2 points for a win, 3 for a skunk, 4 for a double skunk. The top two meet in the final. ' : ''}
        Games played on this phone or on the board count by themselves.
      </p>

      <button className="btn ghost wide" onClick={() => setStopping(true)}>Stop this cup</button>

      <ResultSheet key={editing ?? ''} cup={cup} match={open} onClose={() => setEditing(null)}
        onSave={(w, s) => { onChange(setResult(cup, open!.id, w, s, Date.now())); setEditing(null) }}
        onClear={() => { onChange(clearResult(cup, open!.id)); setEditing(null) }} />
      <Confirm open={boardFor !== null} title="Replace the board game?" text="There is a game under way on the board. Its score is lost." yes="Start this game"
        onYes={() => { const m = boardFor!; setBoardFor(null); toBoard(m, true) }} onNo={() => setBoardFor(null)} />
      <Confirm open={stopping} title="Stop this cup?" text="All the results so far are lost." yes="Stop the cup"
        onYes={() => { setStopping(false); onChange(null) }} onNo={() => setStopping(false)} />
    </>
  )
}

function Player({ p }: { p: CupPlayer }) {
  return (
    <span className="cup-player">
      <Avatar profile={p} size={56} />
      <span className="cup-player-name">{p.name}</span>
    </span>
  )
}

function Fixtures({ cup, onPick }: { cup: CupData; onPick?: (id: string) => void }) {
  const rounds = [...new Set(cup.matches.map(m => m.round))].sort((x, y) => x - y)
  return (
    <>
      {rounds.map(r => (
        <Section key={r} title={roundName(cup, r)}>
          <ol className="list cup-list">
            {cup.matches.map((m, i) => {
              if (m.round !== r) return null
              const ready = m.a !== null && m.b !== null
              const body = (
                <>
                  <span className="cup-no" aria-label={`Game ${i + 1}`}>{i + 1}</span>
                  <span className="grow">
                    <span className="row-title">{pairName(cup, m)}</span>
                    <span className="row-sub">
                      {m.winner !== null ? `${cup.players[m.winner].name} won${SKUNK_WORD[m.skunk]}` : ready ? 'To play' : 'Waiting'}
                    </span>
                  </span>
                  {m.winner !== null && <Icon name="check" size={18} />}
                </>
              )
              return (
                <li key={m.id} className="cup-fixture">
                  {ready && onPick
                    ? <button className={`list-row${m.winner !== null ? ' cup-played' : ''}`} onClick={() => onPick(m.id)}>{body}</button>
                    : <div className="list-row">{body}</div>}
                </li>
              )
            })}
          </ol>
        </Section>
      ))}
    </>
  )
}

function CupTable({ cup, myId }: { cup: CupData; myId: string }) {
  const rows = useMemo(() => standings(cup), [cup])
  return (
    <div className="league-wrap">
      <table className="league-table">
        <caption className="visually-hidden">Table</caption>
        <thead>
          <tr>
            <th scope="col"><span className="visually-hidden">Position</span><span aria-hidden="true">#</span></th>
            <th scope="col" className="who">Player</th>
            <th scope="col" className="col">Played</th>
            <th scope="col" className="col">Won</th>
            <th scope="col" className="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const p = cup.players[r.player]
            return (
              <tr key={p.id} className={p.id === myId ? 'me' : undefined}>
                <td className="num">{i + 1}</td>
                <th scope="row" className="who">
                  <div className="league-person">
                    <Avatar profile={p} size={32} />
                    <span className="grow"><span className="row-title">{p.name}{p.id === myId ? ' (you)' : ''}</span></span>
                  </div>
                </th>
                <td className="num col">{r.played}</td>
                <td className="num col">{r.won}</td>
                <td className="num col league-pts">{r.points}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ResultSheet({ cup, match, onClose, onSave, onClear }: {
  cup: CupData; match: CupMatch | null; onClose: () => void; onSave: (winner: number, skunk: Skunk) => void; onClear: () => void
}) {
  const [winner, setWinner] = useState<number | null>(match?.winner ?? null)
  const [skunk, setSkunk] = useState<Skunk>(match?.skunk ?? 0)
  const [clearing, setClearing] = useState(false)

  if (!match || match.a === null || match.b === null) return null
  const played = match.winner !== null
  // A league final is drawn again after any change; a later knockout game is undone if it was played.
  const later = dependents(cup, match.id).some(d => cup.format === 'league' || cup.matches.find(x => x.id === d)?.winner != null)
  const skunks = [{ value: 0 as Skunk, label: 'Win' }, { value: 1 as Skunk, label: 'Skunk' },
    ...(cup.target === 121 ? [{ value: 2 as Skunk, label: 'Double' }] : [])]

  return (
    <Sheet open onClose={onClose} title={`Game ${gameNo(cup, match.id)}`}>
      {clearing ? (
        <div className="stack">
          <p>Clear this result?{later ? ' The games that came after it are cleared too.' : ''}</p>
          <button className="btn danger wide" onClick={onClear}>Clear the result</button>
          <button className="btn wide" onClick={() => setClearing(false)}>Keep it</button>
        </div>
      ) : (
        <div className="stack">
          <fieldset className="seg-field">
            <legend className="field-label">Who won?</legend>
            <div className="cup-two">
              {[match.a, match.b].map(i => (
                <button key={i} type="button" className="cup-pick" aria-pressed={winner === i} onClick={() => setWinner(i)}>
                  <Avatar profile={cup.players[i]} size={48} />
                  <span className="cup-player-name">{cup.players[i].name}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <Segmented<Skunk> label="How" value={skunk} onChange={setSkunk} options={skunks} />
          {played && later && <p className="note"><Icon name="info" size={18} />Changing this clears the games that came after it.</p>}
          <button className="btn primary wide" disabled={winner === null} onClick={() => onSave(winner!, skunk)}>
            {played ? 'Change the result' : 'Save the result'}
          </button>
          {played && <button className="btn ghost wide" onClick={() => setClearing(true)}>Clear the result</button>}
        </div>
      )}
    </Sheet>
  )
}

function Confirm({ open, title, text, yes, onYes, onNo }: {
  open: boolean; title: string; text: string; yes: string; onYes: () => void; onNo: () => void
}) {
  return (
    <Sheet open={open} onClose={onNo} title={title}>
      <div className="stack">
        <p>{text}</p>
        <button className="btn danger wide" onClick={onYes}>{yes}</button>
        <button className="btn wide" onClick={onNo}>Cancel</button>
      </div>
    </Sheet>
  )
}

// ---- Finished

function CupDone({ cup, title, onNew, onChange }: { cup: CupData; title: string; onNew: () => void; onChange: (c: CupData) => void }) {
  const { profile } = useAppData()
  const myId = profile?.id ?? ''
  const [asking, setAsking] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const winner = cup.players[champion(cup)!]
  const open = cup.matches.find(m => m.id === editing) ?? null
  const cupName = title === 'Christmas Cup' ? title : title.toLowerCase()

  return (
    <>
      <section className="cup-champion" aria-labelledby="cup-champ-h">
        <span className="cup-champion-art">
          <Avatar profile={winner} size={120} ring="var(--amber)" />
          <span className="cup-champion-trophy"><Trophy size={52} /></span>
        </span>
        <h2 id="cup-champ-h" className="cup-champion-name">{winner.name} wins the {cupName}</h2>
      </section>

      {cup.format === 'league' && <Section title="Table"><CupTable cup={cup} myId={myId} /></Section>}
      <Fixtures cup={cup} onPick={setEditing} />

      <button className="btn primary big wide" onClick={() => setAsking(true)}>Start a new cup</button>

      <ResultSheet key={editing ?? ''} cup={cup} match={open} onClose={() => setEditing(null)}
        onSave={(w, s) => { onChange(setResult(cup, open!.id, w, s, Date.now())); setEditing(null) }}
        onClear={() => { onChange(clearResult(cup, open!.id)); setEditing(null) }} />
      <Confirm open={asking} title="Start a new cup?" text="This cup and its results are cleared." yes="Start a new cup"
        onYes={() => { setAsking(false); onNew() }} onNo={() => setAsking(false)} />
    </>
  )
}
