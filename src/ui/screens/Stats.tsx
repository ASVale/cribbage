import { useEffect, useMemo, useState } from 'react'
import type { GameRecord } from '../../engine/types'
import type { StatsFilter } from '../../store/types'
import { HandChart, WinRateChart } from './charts'
import { BadgesLink } from './Badges'
import { useCribName } from '../cribName'
import { analyseThrows, computeStats, throwsAnalysed, useAppData } from './deps'
import { Empty, fixed, Page, pct, Section, signed, Tile, TopBar } from './parts'
import { RecordRow } from './records'

function Select<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void
}) {
  return (
    <label>
      <span className="visually-hidden">{label}</span>
      <select className="field" value={String(value)} onChange={e => onChange(options.find(o => String(o[0]) === e.target.value)![0])}>
        {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
      </select>
    </label>
  )
}

const Row = ({ k, v }: { k: string; v: string | number }) => <div><span>{k}</span><span>{v}</span></div>

/** Looks back over every throw without holding up the screen. True once the discard figures are ready. */
function useThrows(records: GameRecord[]) {
  const [ready, setReady] = useState(() => throwsAnalysed(records))
  useEffect(() => {
    const now = throwsAnalysed(records)
    setReady(now)
    if (!now) return analyseThrows(records, () => setReady(true))
  }, [records])
  return ready
}

export function Stats() {
  const data = useAppData()
  const cn = useCribName()
  const [filter, setFilter] = useState<StatsFilter>({ mode: 'all', players: 'all', days: 'all' })
  const ready = useThrows(data.records)
  const s = useMemo(() => computeStats(data.records, filter, Date.now(), ready), [data.records, filter, ready])
  const recent = useMemo(() => {
    const ids = new Set<string>()
    return [...data.records].sort((a, b) => b.endedAt - a.endedAt).filter(r => !ids.has(r.id) && ids.add(r.id)).slice(0, 20)
  }, [data.records])
  const set = (p: Partial<StatsFilter>) => setFilter(f => ({ ...f, ...p }))
  const filtered = filter.mode !== 'all' || filter.players !== 'all' || filter.days !== 'all'

  const history = (
    <Section title="Game history">
      <div className="list">{recent.map(r => <RecordRow key={r.id} r={r} />)}</div>
    </Section>
  )

  return (
    <Page className="is-two">
      <TopBar title="Stats" />
      {data.records.length === 0 ? (
        <Empty icon="stats" title="Nothing to count yet" text="Finish a game and your win rate, hand averages and best scores appear here.">
          <a className="btn primary wide" href="#/new/bot">Play the computer</a>
        </Empty>
      ) : (
        <>
          <div className="list"><BadgesLink /></div>
          <div className="filters" role="group" aria-label="Filters">
            <Select label="Opponents" value={filter.mode} onChange={mode => set({ mode })}
              options={[['all', 'Everyone'], ['friends', 'People'], ['bots', 'Computer']]} />
            <Select label="Players" value={filter.players} onChange={players => set({ players })}
              options={[['all', 'All players'], [2, '2 players'], [3, '3 players'], [4, '4 or more']]} />
            <Select label="Period" value={filter.days} onChange={days => set({ days })}
              options={[['all', 'All time'], [7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']]} />
          </div>

          {s.games === 0 ? (
            <Empty icon="stats" title="No games match" text="Try a longer period or a wider filter.">
              {filtered && <button className="btn wide" onClick={() => setFilter({ mode: 'all', players: 'all', days: 'all' })}>Show everything</button>}
            </Empty>
          ) : (
            // On a wide screen these run down one column and on down a second.
            <div className="flow">
              <div className="panel">
                <p className="dim small" style={{ fontWeight: 800 }}>Win rate</p>
                <div className="hero">
                  <span className="hero-value">{pct(s.winRate)}</span>
                  <span className="dim">{s.wins} won, {s.losses} lost</span>
                </div>
              </div>

              <Section title="Results">
                <div className="tiles">
                  <Tile label="Games" value={s.games} />
                  <Tile label="Streak" value={s.streak > 0 ? `W${s.streak}` : s.streak < 0 ? `L${-s.streak}` : '0'} sub={`Best W${s.bestStreak}`} />
                  <Tile label="Avg. margin" value={signed(s.avgMargin, 0)} sub="points" />
                  <Tile label="Skunks given" value={s.skunksGiven} sub={s.doubleSkunksGiven ? `${s.doubleSkunksGiven} double` : undefined} />
                  <Tile label="Skunks taken" value={s.skunksTaken} sub={s.doubleSkunksTaken ? `${s.doubleSkunksTaken} double` : undefined} />
                  <Tile label="Biggest win" value={s.biggestWin ?? '–'} sub="points" />
                </div>
              </Section>

              {s.trend.length > 1 && (
                <section className="chart-card">
                  <h3>Win rate over time</h3>
                  <WinRateChart trend={s.trend} />
                </section>
              )}

              <Section title="Averages">
                <div className="kv">
                  <Row k="Hand" v={fixed(s.avgHand)} />
                  <Row k="Hand as dealer" v={fixed(s.avgHandDealer)} />
                  <Row k="Hand as non-dealer" v={fixed(s.avgHandPone)} />
                  <Row k={cn('Crib')} v={fixed(s.avgCrib)} />
                  <Row k="Pegging a deal" v={fixed(s.avgPeg)} />
                  <Row k="Pegging as dealer" v={fixed(s.avgPegDealer)} />
                  <Row k="Pegging as non-dealer" v={fixed(s.avgPegPone)} />
                </div>
              </Section>

              {s.handHistogram.some(Boolean) && (
                <section className="chart-card">
                  <h3>Hand scores</h3>
                  <HandChart histogram={s.handHistogram} />
                </section>
              )}

              <Section title="Skill">
                <div className="kv">
                  <Row k="Points found when counting" v={pct(s.countAccuracy)} />
                  <Row k="Points missed" v={s.pointsMissed} />
                  <Row k="Best throw chosen" v={ready ? pct(s.discardBest) : '…'} />
                  <Row k="Points given up by throws" v={!ready ? '…' : s.discardLoss === null ? '–' : `${fixed(s.discardLoss, 2)} a deal`} />
                  <Row k="Muggins won / lost" v={`${s.mugginsWon} / ${s.mugginsLost}`} />
                </div>
              </Section>

              <Section title="Bests">
                <div className="tiles two">
                  <Tile label="Best hand" value={s.bestHand ?? '–'} />
                  <Tile label={cn('Best crib')} value={s.bestCrib ?? '–'} />
                  <Tile label="20+ hands" value={s.hands20Plus} />
                  <Tile label="His heels" value={s.heels} sub={`in ${s.deals} deals`} />
                </div>
              </Section>

              {history}
            </div>
          )}
          {s.games === 0 && history}
        </>
      )}
    </Page>
  )
}
