import { useState } from 'react'
import { BOSS_ID, GUEST_ID, HEAD_START, LADDER, OPPONENTS, opponentSeat, SKUNKS_ID, type OpponentId } from '../../ai/family'
import { useFestive } from '../festive'
import type { GameConfig, SeatInfo } from '../../engine/types'
import { nextRung } from '../../store/store'
import { Avatar, Icon } from '../kit'
import { recordGame, setActive } from './active'
import { ConfigFields } from './ConfigFields'
import { createLocalSession, updateSettings, useAppData } from './deps'
import { go, Page, TopBar } from './parts'
import { guardStart } from './StartGuard'
import './extras.css'

/** The last opponent always plays the full game, and takes whatever the player misses. */
const BOSS_CONFIG: GameConfig = { players: 2, target: 121, scoring: 'muggins' }
/** The order of play: the family from youngest to oldest, then whoever is hiding. */
const STEPS: OpponentId[] = [...LADDER, BOSS_ID]
const face = (id: OpponentId) => ({ name: OPPONENTS[id].name, avatar: `preset:${id}` })
const tick = <span className="family-tick"><Icon name="check" size={14} strokeWidth={3} /></span>

/**
 * Play the drawn people as computer opponents, one at a time and in order: youngest first, each harder than the last.
 * Only the next one, and those already beaten, can be played. Beating all six brings out one more.
 * Progress is kept on this phone.
 */
export function FamilyGame({ first }: { first?: OpponentId }) {
  const data = useAppData()
  const me: SeatInfo = { ...data.profile!, kind: 'human' }
  const { beaten, boss } = data.family
  const festive = useFestive()
  // Not a step on the ladder, and never mentioned: they are here only for somebody who has met them and beaten them.
  const skunks = data.skunks.beaten !== null
  const done = (id: OpponentId) => (id === BOSS_ID ? boss !== null : beaten[id] !== undefined)
  const next = nextRung(data.family)
  const count = LADDER.filter(done).length
  const [config, setConfig] = useState<GameConfig>(() => ({ players: 2, target: data.settings.lastConfig.target, scoring: data.settings.lastConfig.scoring }))
  // Start on whoever is next: the visitor first, while he is here and unbeaten.
  const [pick, setPick] = useState<OpponentId>(() => (first === SKUNKS_ID && skunks ? first : festive && beaten[GUEST_ID] === undefined ? GUEST_ID : next ?? BOSS_ID))
  const vsBoss = pick === BOSS_ID
  const shown = vsBoss ? BOSS_CONFIG : config
  const step = STEPS.indexOf(pick)

  const start = () => guardStart(() => {
    // Only the length and the scoring are this screen's to change: the table size and pairs stay as the setup screen left them.
    if (!vsBoss) updateSettings({ lastConfig: { ...data.settings.lastConfig, target: config.target, scoring: config.scoring } })
    setActive(createLocalSession({ mode: 'bot', config: shown, seats: [me, opponentSeat(pick)], mySeats: [0], onRecord: recordGame }))
    go('#/game')
  })

  return (
    <Page className="is-two">
      <TopBar title="Play the family" back="#/" />
      {/* On a wide screen: the family to choose from on the left, the one chosen, the game and Start on the right. */}
      <div className="cols">
      <div className="col">
      <div className="panel stack" style={{ gap: 'var(--s2)' }}>
        <div className="family-progress">
          <b className="num">{count} of {LADDER.length} beaten</b>
          <span className="badge-bar" aria-hidden><span style={{ transform: `scaleX(${count / LADDER.length})` }} /></span>
        </div>
        <p className="dim small">
          {boss !== null ? 'You beat the Muggins. His picture is yours to wear: find it under Profile, Edit.'
            : next === BOSS_ID ? 'You beat them all. Somebody new has turned up.'
              : 'Beat them in order, youngest first. Each is harder than the last, and somebody is waiting at the end.'}
        </p>
      </div>

      <fieldset className="seg-field">
        <legend className="field-label">Opponent</legend>
        <div className="family-grid">
          {STEPS.map((id, i) => {
            const last = id === BOSS_ID
            const name = OPPONENTS[id].name
            if (!done(id) && id !== next) {
              return last ? (
                <span key={id} className="family-pick" role="img" aria-label="Locked. Beat everyone else to find out who this is.">
                  <span className="family-mystery" aria-hidden>?</span>
                  <span aria-hidden>Locked</span>
                </span>
              ) : (
                <span key={id} className="family-pick is-locked" role="img" aria-label={`${name}, locked. Beat ${OPPONENTS[STEPS[i - 1]].name} first.`}>
                  <Avatar profile={face(id)} size={56} />
                  <span aria-hidden>{name}</span>
                  <span className="family-tick family-lock" aria-hidden><Icon name="lock" size={13} strokeWidth={2.4} /></span>
                </span>
              )
            }
            return (
              <button key={id} type="button" className={`family-pick${last ? ' is-boss' : ''}`} aria-pressed={pick === id}
                aria-label={`${name}${done(id) ? ', beaten' : ''}`} onClick={() => setPick(id)}>
                <Avatar profile={face(id)} size={56} ring={last ? 'var(--amber)' : undefined} />
                {last ? 'Muggins' : name}
                {done(id) && tick}
              </button>
            )
          })}
          {skunks && (
            <button type="button" className="family-pick is-skunks" aria-pressed={pick === SKUNKS_ID} aria-label={`${OPPONENTS[SKUNKS_ID].name}, beaten`} onClick={() => setPick(SKUNKS_ID)}>
              <Avatar profile={face(SKUNKS_ID)} size={56} ring="#8fbf35" />
              Cam & Bert
              {tick}
            </button>
          )}
          {festive && (
            <button type="button" className="family-pick is-guest" aria-pressed={pick === GUEST_ID}
              aria-label={`${OPPONENTS[GUEST_ID].name}${beaten[GUEST_ID] !== undefined ? ', beaten' : ''}`} onClick={() => setPick(GUEST_ID)}>
              <Avatar profile={face(GUEST_ID)} size={56} ring="#d42b2b" />
              Santa
              {beaten[GUEST_ID] !== undefined && tick}
            </button>
          )}
        </div>
      </fieldset>
      </div>

      <div className="col">
      <div className="seat-row family-who">
        <Avatar profile={face(pick)} size={56} ring="var(--peg-1)" />
        <div className="grow">
          <span className="row-title">{OPPONENTS[pick].name}</span>
          <span className="row-sub" style={{ whiteSpace: 'normal' }}>{OPPONENTS[pick].says}</span>
        </div>
        <span className="chip">{pick === SKUNKS_ID ? 'Any time' : step < 0 ? 'Visitor' : `Level ${step + 1} of ${STEPS.length}`}</span>
      </div>

      {vsBoss
        ? <p className="note"><Icon name="info" size={20} /><span>The Muggins plays the full game to 121, takes any points you miss, and starts {HEAD_START} points ahead: points he pinched before you sat down.</span></p>
        : <ConfigFields config={config} onChange={setConfig} twoOnly />}
      {pick === GUEST_ID && (
        <p className="note"><Icon name="info" size={20} /><span>{beaten[GUEST_ID] !== undefined
          ? 'You beat Father Christmas. Your Santa hat is under Profile.'
          : 'Father Christmas is here until 5 January. Beat him to keep a Santa hat for your picture all year.'}</span></p>
      )}

      <button className="btn primary big wide" onClick={start}>Start game</button>
      </div>
      </div>
    </Page>
  )
}
