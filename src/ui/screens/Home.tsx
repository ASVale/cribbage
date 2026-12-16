import { useMemo, useState } from 'react'
import { Avatar, Icon } from '../kit'
import { getActive, netDeps, setActive } from './active'
import { computeStats, dailyHand, dateKey, discardSaved, PlayingCard, resumeSaved, savedGame, useAppData } from './deps'
import { dismissInstallHint, showInstallHint } from './install'
import { ago, ArtBot, ArtLocal, ArtOnline, go, ModeCard, Page, pct, Section } from './parts'
import { RecordRow } from './records'

function greeting(h = new Date().getHours()) {
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function Home() {
  const data = useAppData()
  const profile = data.profile!
  const stats = useMemo(() => computeStats(data.records, { mode: 'all', players: 'all', days: 'all' }), [data.records])
  const [saved, setSaved] = useState(savedGame)
  const [hint, setHint] = useState(showInstallHint)
  const today = dateKey(new Date())
  const hand = useMemo(() => dailyHand(today), [today])
  const todayResult = data.daily[today]
  const recent = useMemo(() => [...data.records].sort((a, b) => b.endedAt - a.endedAt).slice(0, 4), [data.records])

  const resume = () => {
    const s = getActive() ?? resumeSaved(netDeps())
    if (!s) { discardSaved(); setSaved(null); return }
    setActive(s)
    go(s.getSnapshot().status === 'lobby' ? '#/lobby' : '#/game')
  }

  return (
    <Page>
      <header className="hello">
        <a href="#/profile" aria-label="Your profile"><Avatar profile={profile} size={56} ring="var(--green)" /></a>
        <div className="grow">
          <p className="dim small">{greeting()}</p>
          <h1>{profile.name}</h1>
          <div className="hello-stats">
            {stats.games
              ? <><span>Win rate <b>{pct(stats.winRate)}</b></span><span><b>{stats.games}</b> games</span></>
              : <span>Your first game is waiting</span>}
          </div>
        </div>
      </header>

      {saved && (
        <button className="continue" onClick={resume}>
          <span className="play-dot"><Icon name="play" size={20} /></span>
          <span className="grow">
            <span className="row-title">Continue game</span>
            <span className="small" style={{ opacity: .85 }}>
              {saved.players.map((p, i) => `${p} ${saved.scores[i] ?? 0}`).join(' · ')} · {ago(saved.at)}
            </span>
          </span>
          <Icon name="forward" size={20} />
        </button>
      )}

      {hint && (
        <div className="install-hint">
          <Icon name="install" />
          <span className="grow">Add Cribbage to your home screen. On iPhone, browsers may clear data of sites that are not installed.</span>
          <span className="stack" style={{ gap: 0 }}>
            <a className="link-btn" href="#/install" onClick={() => { dismissInstallHint() }} style={{ display: 'grid', placeItems: 'center' }}>How</a>
            <button className="link-btn" style={{ color: 'var(--text-dim)' }} onClick={() => { dismissInstallHint(); setHint(false) }}>Not now</button>
          </span>
        </div>
      )}

      <a className="teaser" href="#/daily">
        <span className="teaser-cards" aria-hidden>
          {hand.cards.slice(0, 4).map(c => <PlayingCard key={c} card={c} width={38} />)}
        </span>
        <span className="teaser-text">
          <span className="small" style={{ fontWeight: 800 }}>Today's hand</span>
          <span className="row-title" style={{ whiteSpace: 'normal' }}>
            {todayResult ? (todayResult.rank === 1 ? 'You found the best throw' : `Your throw ranked ${todayResult.rank} of 15`) : 'Six cards. What would you throw?'}
          </span>
          <span className="small">{hand.isDealer ? 'Your crib' : "Opponent's crib"} · {hand.scores[0]} to {hand.scores[1]}</span>
        </span>
        <Icon name="forward" size={20} />
      </a>

      <Section title="Play">
        <div className="stack" style={{ gap: 'var(--s2)' }}>
          <ModeCard art={<ArtOnline />} title="Play online" text="Friends on their own phones, by code or link." href="#/online" />
          <ModeCard art={<ArtLocal />} title="Same phone" text="Pass this phone around the table." href="#/new/local" />
          <ModeCard art={<ArtBot />} title="Play the computer" text="Three levels, from gentle to sharp." href="#/new/bot" accent />
        </div>
      </Section>

      {recent.length > 0 && (
        <Section title="Recent games" action={<a className="link-btn" href="#/stats" style={{ display: 'grid', placeItems: 'center' }}>All stats</a>}>
          <div className="list">{recent.map(r => <RecordRow key={r.id} r={r} />)}</div>
        </Section>
      )}
    </Page>
  )
}
