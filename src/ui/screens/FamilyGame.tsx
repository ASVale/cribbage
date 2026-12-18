import { useState } from 'react'
import { BOSS_ID, FAMILY_IDS, GUEST_ID, OPPONENTS, opponentSeat, type OpponentId } from '../../ai/family'
import { useFestive } from '../festive'
import type { GameConfig, SeatInfo } from '../../engine/types'
import { bossUnlocked } from '../../store/store'
import { Avatar, Icon } from '../kit'
import { recordGame, setActive } from './active'
import { ConfigFields, LEVELS } from './ConfigFields'
import { createLocalSession, updateSettings, useAppData } from './deps'
import { go, Page, TopBar } from './parts'
import { guardStart } from './StartGuard'
import './extras.css'

/** The last opponent always plays the full game, and takes whatever the player misses. */
const BOSS_CONFIG: GameConfig = { players: 2, target: 121, scoring: 'muggins' }
const face = (id: OpponentId) => ({ name: OPPONENTS[id].name, avatar: `preset:${id}` })
const levelOf = (id: OpponentId) => LEVELS.find(l => l.value === OPPONENTS[id].style.level)?.label ?? ''

function Faces({ label, value, beaten, bossOpen, bossBeaten, guest, taken, onPick }: {
  label: string; value: OpponentId; beaten: Record<string, number>; bossOpen: boolean; bossBeaten: boolean
  /** Father Christmas is visiting. */
  guest: boolean
  /** Already sitting in the other seat. */
  taken?: OpponentId
  onPick: (id: OpponentId) => void
}) {
  return (
    <fieldset className="seg-field">
      <legend className="field-label">{label}</legend>
      <div className="family-grid">
        {FAMILY_IDS.map(id => {
          const won = beaten[id] !== undefined
          return (
            <button key={id} type="button" className="family-pick" aria-pressed={value === id} disabled={taken === id}
              aria-label={`${OPPONENTS[id].name}${won ? ', beaten' : ''}`} onClick={() => onPick(id)}>
              <Avatar profile={face(id)} size={56} />
              {OPPONENTS[id].name}
              {won && <span className="family-tick"><Icon name="check" size={14} strokeWidth={3} /></span>}
            </button>
          )
        })}
        {bossOpen ? (
          <button type="button" className="family-pick is-boss" aria-pressed={value === BOSS_ID}
            aria-label={`${OPPONENTS[BOSS_ID].name}${bossBeaten ? ', beaten' : ''}`} onClick={() => onPick(BOSS_ID)}>
            <Avatar profile={face(BOSS_ID)} size={56} ring="var(--amber)" />
            Muggins
            {bossBeaten && <span className="family-tick"><Icon name="check" size={14} strokeWidth={3} /></span>}
          </button>
        ) : (
          <span className="family-pick" role="img" aria-label="Locked. Beat everyone else to find out who this is.">
            <span className="family-mystery" aria-hidden>?</span>
            <span aria-hidden>Locked</span>
          </span>
        )}
        {guest && (
          <button type="button" className="family-pick is-guest" aria-pressed={value === GUEST_ID} disabled={taken === GUEST_ID}
            aria-label={`${OPPONENTS[GUEST_ID].name}${beaten[GUEST_ID] !== undefined ? ', beaten' : ''}`} onClick={() => onPick(GUEST_ID)}>
            <Avatar profile={face(GUEST_ID)} size={56} ring="#d42b2b" />
            Santa
            {beaten[GUEST_ID] !== undefined && <span className="family-tick"><Icon name="check" size={14} strokeWidth={3} /></span>}
          </button>
        )}
      </div>
    </fieldset>
  )
}

/** Play the drawn people as computer opponents. Beating all seven brings out one more. Progress is kept on this phone. */
export function FamilyGame() {
  const data = useAppData()
  const me: SeatInfo = { ...data.profile!, kind: 'human' }
  const { beaten, boss } = data.family
  const bossOpen = bossUnlocked(data.family)
  const festive = useFestive()
  const count = FAMILY_IDS.filter(id => beaten[id] !== undefined).length
  const [config, setConfig] = useState<GameConfig>(data.settings.lastConfig)
  const [picks, setPicks] = useState<[OpponentId, OpponentId]>(() => {
    // Start on whoever is still to beat: the newcomer first, when they have just turned up.
    const todo = FAMILY_IDS.filter(id => beaten[id] === undefined)
    const first: OpponentId = festive && beaten[GUEST_ID] === undefined ? GUEST_ID : bossOpen && boss === null ? BOSS_ID : todo[0] ?? FAMILY_IDS[0]
    return [first, FAMILY_IDS.find(id => id !== first && beaten[id] === undefined) ?? FAMILY_IDS.find(id => id !== first)!]
  })
  const vsBoss = picks[0] === BOSS_ID
  const shown = vsBoss ? BOSS_CONFIG : config
  const opponents = picks.slice(0, shown.players - 1)

  const pick = (seat: 0 | 1, id: OpponentId) => setPicks(p => {
    const next: [OpponentId, OpponentId] = [...p]
    next[seat] = id
    if (next[0] === next[1]) next[1 - seat] = FAMILY_IDS.find(x => x !== id)!
    return next
  })

  const start = () => guardStart(() => {
    if (!vsBoss) updateSettings({ lastConfig: config })
    const seats: SeatInfo[] = [me, ...opponents.map(opponentSeat)]
    setActive(createLocalSession({ mode: 'bot', config: shown, seats, mySeats: [0], onRecord: recordGame }))
    go('#/game')
  })

  return (
    <Page>
      <TopBar title="Play the family" back="#/" />

      <div className="panel stack" style={{ gap: 'var(--s2)' }}>
        <div className="family-progress">
          <b className="num">{count} of {FAMILY_IDS.length} beaten</b>
          <span className="badge-bar" aria-hidden><span style={{ transform: `scaleX(${count / FAMILY_IDS.length})` }} /></span>
        </div>
        <p className="dim small">
          {boss !== null ? 'You beat the Muggins. His picture is yours to wear: find it under Profile, Edit.'
            : bossOpen ? 'You beat them all. Somebody new has turned up.'
              : 'Beat all seven and somebody new turns up. Your progress is kept on this phone.'}
        </p>
      </div>

      <Faces label={shown.players === 3 ? 'First opponent' : 'Opponent'} value={picks[0]} beaten={beaten} bossOpen={bossOpen} bossBeaten={boss !== null} guest={festive} onPick={id => pick(0, id)} />
      {shown.players === 3 && (
        <Faces label="Second opponent" value={picks[1]} beaten={beaten} bossOpen={false} bossBeaten={false} guest={festive} taken={picks[0]} onPick={id => pick(1, id)} />
      )}

      <div className="stack" style={{ gap: 'var(--s2)' }}>
        {opponents.map((id, i) => (
          <div key={id} className="seat-row family-who">
            <Avatar profile={face(id)} size={56} ring={`var(--peg-${i + 1})`} />
            <div className="grow">
              <span className="row-title">{OPPONENTS[id].name}</span>
              <span className="row-sub" style={{ whiteSpace: 'normal' }}>{OPPONENTS[id].says}</span>
            </div>
            <span className="chip">{levelOf(id)}</span>
          </div>
        ))}
      </div>

      {vsBoss
        ? <p className="note"><Icon name="info" size={20} /><span>The Muggins plays the full game to 121, and takes any points you miss.</span></p>
        : <ConfigFields config={config} onChange={setConfig} />}
      {opponents.includes(GUEST_ID) && (
        <p className="note"><Icon name="info" size={20} /><span>{beaten[GUEST_ID] !== undefined
          ? 'You beat Father Christmas. Your Santa hat is under Profile.'
          : 'Father Christmas is here until 5 January. Beat him to keep a Santa hat for your picture all year.'}</span></p>
      )}

      <button className="btn primary big wide" onClick={start}>Start game</button>
    </Page>
  )
}
