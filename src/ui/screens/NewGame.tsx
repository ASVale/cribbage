import { useId, useState } from 'react'
import { canPair } from '../../engine/table'
import type { BotLevel, GameConfig, SeatInfo } from '../../engine/types'
import { FAMILY_IDS, OPPONENTS } from '../../ai/family'
import { Avatar, Sheet } from '../kit'
import { recordGame, setActive } from './active'
import { NAME_MAX } from './Character'
import { ConfigFields, LEVELS } from './ConfigFields'
import { createLocalSession, nameError, updateSettings, useAppData } from './deps'
import { Lineup, SeatingNote, type LineupSlot } from './Lineup'
import { botCast, buildTable, groupsOf, mixed, rowNote, swapped } from './pairing'
import { go, Page, Segmented, TopBar } from './parts'
import { guardStart } from './StartGuard'
import { pictureFor } from './who'

export { botSeat, rowNote } from './pairing'
const levelName = (l?: BotLevel) => LEVELS.find(x => x.value === l)?.label ?? ''
const DEFAULT_LEVEL: BotLevel = 'medium'
/** Up to five computer players. */
const BOTS = [0, 1, 2, 3, 4]

export function NewGame({ kind }: { kind: 'local' | 'bot' }) {
  const data = useAppData()
  const me: SeatInfo = { ...data.profile!, kind: 'human' }
  const [config, setConfig] = useState<GameConfig>(data.settings.lastConfig)
  /** Every computer player's level, by computer player. Names go with the computer player, not the place. */
  const [levels, setLevels] = useState<BotLevel[]>(BOTS.map(() => DEFAULT_LEVEL))
  const [custom, setCustom] = useState(false)
  /** Which computer player stands in each place after me. The people list IS the pairing order. */
  const [lineup, setLineup] = useState<number[]>(BOTS)
  const [guests, setGuests] = useState<(SeatInfo | null)[]>([me, null, null, null, null, null])
  const [picked, setPicked] = useState<number | null>(null)
  const [editing, setEditing] = useState<number | null>(null)

  const n = config.players
  const pairs = !!config.pairs && canPair(n)
  const cast = botCast(levels, [me.name])
  const people: (SeatInfo | null)[] = kind === 'bot' ? [me, ...lineup.slice(0, n - 1).map(k => cast[k])] : guests.slice(0, n)
  const localReady = people.every(Boolean)
  const meAt = people.findIndex(p => p?.id === me.id)
  const meSeated = kind === 'bot' || meAt >= 0

  const choose = (c: GameConfig) => { setConfig(c); setPicked(null) }

  const start = () => guardStart(() => {
    const { table, mySeats } = buildTable({ target: config.target, scoring: config.scoring, pairs }, people as SeatInfo[], me.id)
    updateSettings({ lastConfig: { players: n, target: config.target, scoring: config.scoring, pairs: !!config.pairs } })
    setActive(createLocalSession({ mode: kind, config: table.config, seats: table.seats, mySeats, onRecord: recordGame }))
    go('#/game')
  })

  const swapPeople = (a: number, b: number) => {
    if (kind === 'bot') setLineup(l => swapped(l, a - 1, b - 1))
    else setGuests(g => swapped(g, a, b))
  }
  const mix = () => {
    if (kind === 'bot') setLineup(l => [...mixed(l.slice(0, n - 1), 0), ...l.slice(n - 1)])
    else setGuests(g => [...mixed(g.slice(0, n), 0), ...g.slice(n)])
    setPicked(null)
  }
  const tap = (i: number) => {
    if (!pairs || !people[i]) { if (kind === 'local') setEditing(i); return }
    if (picked === null) setPicked(i)
    else if (picked === i) setPicked(null)
    else { swapPeople(picked, i); setPicked(null) }
  }

  const place = (seat: number, p: SeatInfo) => {
    setGuests(prev => {
      const next = [...prev]
      const was = next.findIndex(x => x?.id === p.id)
      if (was >= 0 && was !== seat) next[was] = next[seat]
      next[seat] = p
      return next
    })
    setEditing(null)
  }

  const bots = n - 1
  const names = people.map(p => p?.name ?? '')
  const slots: LineupSlot[] = people.map((p, i) => {
    const level = p?.kind === 'bot' ? p.botLevel : undefined
    const botNo = p ? cast.findIndex(c => c.id === p.id) : -1
    // The second of a pair that shares a hand never plays a card of their own, so their level means nothing.
    const sharer = pairs && n === 5 && i < 4 && i % 2 === 1
    return {
      key: p?.id ?? `open-${i}`, person: p, mine: i === meAt,
      sub: p ? rowNote({ i, n, pairs, kind, meAt, names }) : undefined,
      chip: level && !custom ? levelName(level) : undefined,
      fixed: kind === 'bot' && i === 0,
      below: level && custom && botNo >= 0 && !sharer
        ? <MiniLevel name={p!.name} value={level} onChange={v => setLevels(l => l.map((x, k) => k === botNo ? v : x))} /> : undefined,
    }
  })
  const heading = pairs ? 'Who is with whom' : kind === 'bot' ? 'Opponents' : 'Who sits where'

  return (
    <Page className="is-two">
      <TopBar title={kind === 'bot' ? 'Play the computer' : 'Same phone'} back="#/" />
      {/* On a wide screen: the choices on the left, who is playing and Start on the right. */}
      <div className="cols">
      <div className="col">
      <ConfigFields config={config} onChange={choose} />

      {kind === 'bot' && bots > 0 && (
        <section className="stack" style={{ gap: 'var(--s1)' }}>
          {custom
            ? <button className="link-btn who-link" onClick={() => { setLevels(l => l.map(() => l[lineup[0]])); setCustom(false) }}>Same level for all</button>
            : <>
              <Segmented label={bots > 1 ? 'Computer players' : 'Computer player'} value={levels[lineup[0]]} options={LEVELS} hints
                onChange={v => setLevels(l => l.map(() => v))} />
              {bots > 1 && <button className="link-btn who-link" onClick={() => setCustom(true)}>Set each level on its own</button>}
            </>}
        </section>
      )}
      </div>

      <div className="col">
      <section className="stack" aria-labelledby="seats-h" style={{ gap: 'var(--s2)' }}>
        <h2 id="seats-h" className="field-label" style={{ marginBottom: 0 }}>{heading}</h2>
        {pairs ? <>
          <SeatingNote count={n} />
          <div className="who-tools">
            <p className="dim small grow" aria-live="polite">
              {picked !== null ? `Now tap who ${people[picked]?.name ?? 'they'} swaps places with.` : 'Tap one player, then another, to swap them.'}
            </p>
            <button className="btn who-mix" onClick={mix}>Mix the pairs</button>
          </div>
        </> : kind === 'local' && <p className="dim small">Play goes round in this order. Seat 1 cuts first.</p>}
        <Lineup slots={slots} pairs={pairs} picked={picked} onTap={kind === 'local' || pairs ? tap : undefined}
          onEdit={kind === 'local' && pairs ? setEditing : undefined}
          tapLabel={i => pairs ? (people[i] ? undefined : 'Choose a player') : `Seat ${i + 1}, ${people[i]?.name ?? 'choose a player'}`} />
        {kind === 'local' && !meSeated && localReady && <p className="field-error">Give yourself a seat so the game counts in your stats.</p>}
      </section>

      <button className="btn primary big wide" disabled={!localReady || !meSeated} onClick={start}>Start game</button>
      </div>
      </div>

      {kind === 'local' && (
        <SeatSheet
          open={editing !== null} seat={editing ?? 0} title={pairs && editing !== null ? seatTitle(editing, n) : undefined} me={me}
          friends={data.friends.map(f => ({ id: f.id, name: f.name, avatar: f.avatar, kind: 'human' as const }))}
          onClose={() => setEditing(null)} onPick={p => place(editing!, p)}
        />
      )}
    </Page>
  )
}

/** "Pair 2, first player" for the sheet that chooses somebody. */
export const seatTitle = (i: number, n: number) => {
  const g = groupsOf(n, true)?.find(x => x.members.includes(i))
  return g ? (g.alone ? g.label : `${g.label}, ${g.members[0] === i ? 'first' : 'second'} player`) : `Seat ${i + 1}`
}

/** A level for one computer player: three buttons in a row. */
function MiniLevel({ name, value, onChange }: { name: string; value: BotLevel; onChange: (v: BotLevel) => void }) {
  const group = useId()
  return (
    <fieldset className="seg-field who-level">
      <legend className="visually-hidden">Level, {name}</legend>
      <div className="seg">
        {LEVELS.map(o => (
          <label key={o.value} className={`seg-opt${o.value === value ? ' on' : ''}`}>
            <input type="radio" name={group} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function SeatSheet({ open, seat, title, me, friends, onClose, onPick }: {
  open: boolean; seat: number; title?: string; me: SeatInfo; friends: SeatInfo[]; onClose: () => void; onPick: (p: SeatInfo) => void
}) {
  const [guest, setGuest] = useState('')
  const [tried, setTried] = useState(false)
  const err = nameError(guest)
  const add = (name: string) => onPick({ id: `guest-${Date.now().toString(36)}`, name, avatar: pictureFor(name), kind: 'human' })
  const addGuest = () => {
    setTried(true)
    if (err) return
    add(guest.trim())
    setGuest(''); setTried(false)
  }
  return (
    <Sheet open={open} onClose={onClose} title={title ?? `Seat ${seat + 1}`}>
      <div className="stack">
        <div className="list">
          {[me, ...friends].map(p => (
            <button key={p.id} className="list-row" onClick={() => onPick(p)}>
              <Avatar profile={p} size={40} />
              <span className="grow row-title">{p.id === me.id ? `${p.name} (you)` : p.name}</span>
            </button>
          ))}
        </div>
        {!friends.length && <p className="dim small">Friends you add appear here, so games on this phone count for them too.</p>}
        <h3>Or one of the family</h3>
        <div className="who-grid">
          {FAMILY_IDS.map(id => (
            <button key={id} type="button" className="who-pick" onClick={() => add(OPPONENTS[id].name)}>
              <Avatar profile={{ name: OPPONENTS[id].name, avatar: `preset:${id}` }} size={60} />{OPPONENTS[id].name}
            </button>
          ))}
        </div>
        <h3>Or somebody else</h3>
        <div className="row">
          <input className="field grow" placeholder="Guest name" value={guest} maxLength={NAME_MAX} aria-label="Guest name"
            onChange={e => setGuest(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addGuest() }} />
          <button className="btn primary" onClick={addGuest}>Add</button>
        </div>
        {tried && err && <p className="field-error" role="alert">{err}</p>}
      </div>
    </Sheet>
  )
}
