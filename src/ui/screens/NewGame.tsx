import { useState } from 'react'
import type { BotLevel, GameConfig, SeatInfo } from '../../engine/types'
import { Avatar, Icon, PICKABLE_AVATARS, Sheet } from '../kit'
import { recordGame, setActive } from './active'
import { AvatarPicker } from './AvatarPicker'
import { ConfigFields, LEVELS } from './ConfigFields'
import { createLocalSession, nameError, updateSettings, useAppData } from './deps'
import { go, Page, Segmented, TopBar } from './parts'
import { guardStart } from './StartGuard'
import { NAME_MAX } from './Welcome'

/** The second name is for a second opponent of the same level. */
const BOT_LOOK: Record<BotLevel, { names: [string, string]; avatar: string }> = {
  easy: { names: ['Pip', 'Dot'], avatar: 'preset:bot-easy' },
  medium: { names: ['Otto', 'Ivy'], avatar: 'preset:bot-medium' },
  hard: { names: ['Wren', 'Rook'], avatar: 'preset:bot-hard' },
}
export function botSeat(level: BotLevel, seat: number, taken: string[] = []): SeatInfo {
  const [first, second] = BOT_LOOK[level].names
  const name = taken.includes(first) ? second : first
  return { id: `bot-${level}-${seat}`, name, avatar: BOT_LOOK[level].avatar, kind: 'bot', botLevel: level }
}
const levelName = (l?: BotLevel) => LEVELS.find(x => x.value === l)?.label ?? ''
const SEAT_COLOURS = ['var(--peg-0)', 'var(--peg-1)', 'var(--peg-2)']

export function NewGame({ kind }: { kind: 'local' | 'bot' }) {
  const data = useAppData()
  const me: SeatInfo = { ...data.profile!, kind: 'human' }
  const [config, setConfig] = useState<GameConfig>(data.settings.lastConfig)
  const [levels, setLevels] = useState<BotLevel[]>(['medium', 'medium'])
  const [people, setPeople] = useState<(SeatInfo | null)[]>([me, null, null])
  const [editing, setEditing] = useState<number | null>(null)

  const seatsFor = (): SeatInfo[] => {
    if (kind === 'bot') {
      const out: SeatInfo[] = [me]
      for (let i = 1; i < config.players; i++) out.push(botSeat(levels[i - 1], i, out.map(s => s.name)))
      return out
    }
    return people.slice(0, config.players) as SeatInfo[]
  }
  const localReady = kind === 'bot' || people.slice(0, config.players).every(Boolean)
  const meSeated = kind === 'bot' || people.slice(0, config.players).some(p => p?.id === me.id)

  const start = () => guardStart(() => {
    const seats = seatsFor()
    updateSettings({ lastConfig: config })
    const mine = seats.map((s, i) => s.kind === 'human' ? i : -1).filter(i => i >= 0)
    const mySeats = [seats.findIndex(s => s.id === me.id), ...mine.filter(i => seats[i].id !== me.id)]
    setActive(createLocalSession({ mode: kind, config, seats, mySeats, onRecord: recordGame }))
    go('#/game')
  })

  const place = (seat: number, p: SeatInfo) => {
    setPeople(prev => {
      const next = [...prev]
      const was = next.findIndex(x => x?.id === p.id)
      if (was >= 0 && was !== seat) next[was] = next[seat]
      next[seat] = p
      return next
    })
    setEditing(null)
  }

  return (
    <Page>
      <TopBar title={kind === 'bot' ? 'Play the computer' : 'Same phone'} back="#/" />
      <ConfigFields config={config} onChange={setConfig} />

      <section className="stack" aria-labelledby="seats-h" style={{ gap: 'var(--s2)' }}>
        <h2 id="seats-h" className="field-label" style={{ marginBottom: 0 }}>{kind === 'bot' ? 'Opponents' : 'Who sits where'}</h2>
        {kind === 'local' && <p className="dim small">Play goes round in this order. Seat 1 cuts first.</p>}
        {Array.from({ length: config.players }, (_, i) => {
          if (kind === 'bot') {
            if (i === 0) return null
            const bot = seatsFor()[i]
            return (
              <div key={i} className="seat-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="row">
                  <Avatar profile={bot} size={44} ring={SEAT_COLOURS[i]} />
                  <div className="grow"><span className="row-title">{bot.name}</span><span className="row-sub">Computer, {levelName(bot.botLevel).toLowerCase()}</span></div>
                </div>
                <Segmented label={config.players === 3 ? `Level, opponent ${i}` : 'Level'} value={levels[i - 1]} options={LEVELS} hints
                  onChange={v => setLevels(l => l.map((x, j) => j === i - 1 ? v : x))} />
              </div>
            )
          }
          const p = people[i]
          return (
            <button key={i} className={`seat-row${p ? '' : ' open'}`} onClick={() => setEditing(i)} style={{ border: p ? 0 : undefined, width: '100%', textAlign: 'left', color: 'inherit' }}>
              <span className="peg-dot" style={{ background: SEAT_COLOURS[i] }} />
              {p ? <Avatar profile={p} size={44} /> : <span className="avatar-photo" style={{ width: 44, height: 44 }}><Icon name="plus" /></span>}
              <span className="grow">
                <span className="row-title">{p ? (p.id === me.id ? `${p.name} (you)` : p.name) : 'Choose a player'}</span>
                <span className="row-sub">Seat {i + 1}</span>
              </span>
              <Icon name="edit" size={20} />
            </button>
          )
        })}
        {kind === 'local' && !meSeated && localReady && <p className="field-error">Give yourself a seat so the game counts in your stats.</p>}
      </section>

      <button className="btn primary big wide" disabled={!localReady || !meSeated} onClick={start}>Start game</button>

      {kind === 'local' && (
        <SeatSheet
          open={editing !== null} seat={editing ?? 0} me={me} friends={data.friends.map(f => ({ id: f.id, name: f.name, avatar: f.avatar, kind: 'human' as const }))}
          onClose={() => setEditing(null)} onPick={p => place(editing!, p)}
        />
      )}
    </Page>
  )
}

function SeatSheet({ open, seat, me, friends, onClose, onPick }: {
  open: boolean; seat: number; me: SeatInfo; friends: SeatInfo[]; onClose: () => void; onPick: (p: SeatInfo) => void
}) {
  const [guest, setGuest] = useState('')
  const [avatar, setAvatar] = useState(`preset:${PICKABLE_AVATARS[5].id}`)
  const [tried, setTried] = useState(false)
  const err = nameError(guest)
  const addGuest = () => {
    setTried(true)
    if (err) return
    onPick({ id: `guest-${Date.now().toString(36)}`, name: guest.trim(), avatar, kind: 'human' })
    setGuest(''); setTried(false)
  }
  return (
    <Sheet open={open} onClose={onClose} title={`Seat ${seat + 1}`}>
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
        <h3>Or a guest</h3>
        <div className="row">
          <input className="field grow" placeholder="Guest name" value={guest} maxLength={NAME_MAX} aria-label="Guest name"
            onChange={e => setGuest(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addGuest() }} />
          <button className="btn primary" onClick={addGuest}>Add</button>
        </div>
        {tried && err && <p className="field-error" role="alert">{err}</p>}
        <AvatarPicker name={guest || 'Guest'} value={avatar} onChange={setAvatar} />
      </div>
    </Sheet>
  )
}
