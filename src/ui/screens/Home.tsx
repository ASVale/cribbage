import { useCallback, useMemo, useState } from 'react'
import { GUEST_ID, LADDER, OPPONENTS, SKUNKS_ID } from '../../ai/family'
import { today as clock } from '../../store/season'
import { twelveView } from '../../store/twelve'
import { useFestive } from '../festive'
import { Snow } from '../kit/festive'
import { trophyHolder } from '../../store/league'
import { corruptText, dropCorrupt, nextRung, recoverCorrupt } from '../../store/store'
import { deviceKV, readSaved } from '../../net/saved'
import { useCribName } from '../cribName'
import { Avatar, Icon, Sheet } from '../kit'
import type { Emote } from '../../net/types'
import { play, speak } from '../feedback'
import { MomentLayer } from '../game/Moments'
import { sayable, voiceOf, VOICE_STYLE, WIN_LINES } from '../game/voices'
import { beanHatOn } from '../kit/decor'
import { getActive, setActive } from './active'
import { quickStats, dailyHand, dateKey, discardSaved, PlayingCard, savedGame, useAppData } from './deps'
import { dismissInstallHint, showInstallHint } from './install'
import { ago, ArtBoard, ArtBot, ArtLocal, ArtOnline, ModeCard, Page, pct, Section } from './parts'
import { BOARD, COMPUTER, LOCAL, ONLINE } from './places'
import { RecordRow } from './records'
import { continueGame } from './StartGuard'
import { riskOfSaved } from './startRisk'
import { toast } from './toast'
import { Trophy } from './Trophy'
import { useWide } from '../wide'

function greeting(h = new Date().getHours()) {
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/** Saved data that could not be read at start is kept aside. Offer to bring back what can be read, or keep a copy. */
function Unreadable() {
  const [text, setText] = useState(corruptText)
  const [open, setOpen] = useState(false)
  const [sure, setSure] = useState(false)
  if (text === null) return null
  const close = () => { setOpen(false); setSure(false) }
  const recover = () => {
    const r = recoverCorrupt()
    if (!r.ok) { toast('It could not be read. Save a copy to keep it.'); return }
    toast(r.added ? `Brought back ${r.added} ${r.added === 1 ? 'item' : 'items'}` : 'Nothing more could be brought back')
    close()
    setText(corruptText())
  }
  const saveCopy = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `cribbage-unreadable-${dateKey(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const remove = () => {
    if (!sure) { setSure(true); return }
    dropCorrupt()
    close()
    setText(null)
  }
  return (
    <>
      <div className="note bad" role="status">
        <Icon name="info" size={20} />
        <span className="grow">Some saved data could not be read.</span>
        <button className="link-btn" onClick={() => setOpen(true)}>Fix</button>
      </div>
      <Sheet open={open} onClose={close} title="Saved data could not be read">
        <div className="stack">
          <p className="dim">It was kept aside. You can bring back the games, friends and daily hands that can still be read.</p>
          <button className="btn primary wide" onClick={recover}>Bring back what I can</button>
          <button className="btn wide" onClick={saveCopy}>Save a copy</button>
          <button className="btn ghost wide" onClick={remove}>{sure ? 'Remove it for good' : 'Remove it'}</button>
        </div>
      </Sheet>
    </>
  )
}

const ArtTree = () => (
  <svg viewBox="0 0 48 48" aria-hidden focusable="false">
    <rect x="21" y="37" width="6" height="7" rx="1" fill="#7a4a22" />
    <path d="M24 5 L33 18 L29 18 L37 29 L31 29 L40 39 L8 39 L17 29 L11 29 L19 18 L15 18 Z" fill="#2c8a55" stroke="#16492c" strokeWidth="1.4" strokeLinejoin="round" />
    <circle cx="21" cy="22" r="2" fill="#e5534b" /><circle cx="28" cy="31" r="2" fill="#f0b23e" /><circle cx="18" cy="34" r="2" fill="#4f9cf0" />
    <path d="M24 1.5 L25.3 4.4 L28.4 4.7 L26 6.8 L26.8 9.8 L24 8.2 L21.2 9.8 L22 6.8 L19.6 4.7 L22.7 4.4 Z" fill="#ffd34d" />
  </svg>
)

const EGG: Emote[] = ['hello', 'lucky', 'thinking', 'hurry', 'ouch', 'laugh', 'gg']
const BEANS = { kind: 'win', beans: true } as const
const SNOW = { kind: 'win', fall: 'snow' } as const
const CONFETTI = { kind: 'win' } as const

export function Home() {
  const data = useAppData()
  const cn = useCribName()
  const wide = useWide()
  const profile = data.profile!
  const stats = useMemo(() => quickStats(data.records, { mode: 'all', players: 'all', days: 'all' }), [data.records])
  const [saved, setSaved] = useState(savedGame)
  const [hint, setHint] = useState(showInstallHint)
  const today = dateKey(new Date())
  const hand = useMemo(() => dailyHand(today), [today])
  const todayResult = data.daily[today]
  const recent = useMemo(() => [...data.records].sort((a, b) => b.endedAt - a.endedAt).slice(0, 4), [data.records])

  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const holdsTrophy = useMemo(() => !!trophyHolder(data.records, profile.id)?.me, [data.records, profile.id])
  // The face on the family card is whoever is next: the first one not beaten yet, then the newcomer.
  const { beaten, boss } = data.family
  const nextUp = nextRung(data.family) ?? LADDER[0]
  const beatenCount = LADDER.filter(id => beaten[id] !== undefined).length
  const familyText = boss !== null ? 'All beaten, the Muggins too. Play anyone again.'
    : beatenCount === LADDER.length ? 'You beat all six. Somebody new is waiting.'
      : beatenCount ? `${beatenCount} of ${LADDER.length} beaten. Next is ${OPPONENTS[nextUp].name}, and each is harder than the last.` : 'Six to beat, youngest first. Each is harder than the last.'

  const festive = useFestive()
  const twelve = useMemo(() => (festive ? twelveView(data.twelve, clock()) : null), [festive, data.twelve])
  const twelveNow = twelve?.days.find(d => d.day === twelve.today)
  const twelveText = !twelve ? '' : twelve.today === 0 ? 'Starts on Christmas Day. One small challenge a day, with a decoration for each.'
    : twelve.count === 12 ? 'All twelve done. Your tree is finished.'
      : `${twelve.count} of 12 done. ${twelveNow?.state === 'done' ? 'Today is done.' : `Today: ${twelveNow?.title ?? ''}.`}`

  // Keep tapping your own name.
  const [egg, setEgg] = useState(0)
  const [beans, setBeans] = useState(false)
  const tapName = () => {
    if (beans) return
    play('pop')
    setEgg(n => n + 1)
    if (egg + 1 < EGG.length) return
    play('big')
    setBeans(true)
    const voice = voiceOf({ ...profile, kind: 'human' })
    if (voice) speak(sayable(WIN_LINES[voice][0], beanHatOn([profile])), VOICE_STYLE[voice])
  }
  const beansDone = useCallback(() => { setBeans(false); setEgg(0) }, [])

  const resume = () => {
    if (continueGame()) return
    discardSaved()
    setSaved(null)
    toast('That game can no longer be continued')
  }
  const endsForOthers = confirmDiscard && !!riskOfSaved(readSaved(deviceKV))?.endsForOthers
  const discard = () => {
    // Leaving a live session first lets a host tell the other players the game is over.
    if (getActive()) setActive(null)
    discardSaved()
    setSaved(null)
    setConfirmDiscard(false)
  }

  const recentGames = recent.length > 0 && (
    <Section title="Recent games" action={<a className="link-btn" href="#/stats" style={{ display: 'grid', placeItems: 'center' }}>All stats</a>}>
      <div className="list">{recent.map(r => <RecordRow key={r.id} r={r} />)}</div>
    </Section>
  )

  return (
    <Page className="is-two">
      {/* Beans belong to the bean hat: an Alex in another hat gets snow at Christmas, or confetti. */}
      <MomentLayer moment={!beans ? null : beanHatOn([profile]) ? BEANS : festive ? SNOW : CONFETTI} onDone={beansDone} />
      {festive && <Snow />}
      {/* On a wide screen: who you are, today's hand and your last games on the left, the ways to play on the right. */}
      <div className="cols">
      <div className="col">
      <header className="hello">
        <a href="#/profile" aria-label="Your profile"><Avatar profile={profile} size={56} ring="var(--green)" mood={EGG[egg - 1]} /></a>
        <div className="grow">
          <p className="dim small">{greeting()}</p>
          <h1 onClick={tapName}>{profile.name}{holdsTrophy && <> <Trophy size={22} label="You hold the family trophy" /></>}</h1>
          <div className="hello-stats">
            {stats.games
              ? <><span>Win rate <b>{pct(stats.winRate)}</b></span><span><b>{stats.games}</b> games</span></>
              : <span>Your first game is waiting</span>}
          </div>
          {data.skunks.smelly > 0 && <p className="smelly-tag">Smelly for {data.skunks.smelly} more {data.skunks.smelly === 1 ? 'game' : 'games'}</p>}
        </div>
      </header>

      {saved && (
        <div className="stack" style={{ gap: 'var(--s1)' }}>
          <button className="continue" onClick={resume}>
            <span className="play-dot"><Icon name="play" size={20} /></span>
            <span className="grow">
              <span className="row-title">{saved.stage === 'lobby' ? 'Back to your room' : 'Continue game'}</span>
              <span className="small" style={{ opacity: .85 }}>
                {saved.stage === 'lobby'
                  ? `${saved.players.join(', ')} · ${ago(saved.at)}`
                  : `${saved.players.map((p, i) => `${p} ${saved.scores[i] ?? 0}`).join(' · ')} · ${ago(saved.at)}`}
              </span>
            </span>
            <Icon name="forward" size={20} />
          </button>
          <button className="link-btn" style={{ alignSelf: 'flex-end', color: 'var(--text-dim)' }} onClick={() => setConfirmDiscard(true)}>Discard</button>
        </div>
      )}

      <Sheet open={confirmDiscard} onClose={() => setConfirmDiscard(false)} title="Discard this game?">
        <div className="stack">
          <p>You will not be able to continue it.</p>
          {endsForOthers && <p><b>The game also ends for the other players.</b></p>}
          <button className="btn wide" onClick={() => setConfirmDiscard(false)}>Keep it</button>
          <button className="btn primary wide" onClick={discard}>Discard game</button>
        </div>
      </Sheet>

      <Unreadable />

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
          <span className="small">{cn(hand.isDealer ? 'Your crib' : "Opponent's crib")} · {hand.scores[0]} to {hand.scores[1]}</span>
        </span>
        <Icon name="forward" size={20} />
      </a>

      {wide && recentGames}
      </div>

      <div className="col">
      {festive && (
        <Section title="Christmas">
          <div className="stack" style={{ gap: 'var(--s2)' }}>
            <ModeCard art={<Trophy size={40} />} title="Christmas Cup" text="A tournament for the whole table. 3 to 8 players." href="#/cup" accent />
            <ModeCard art={<Avatar profile={{ name: '', avatar: `preset:${GUEST_ID}` }} size={52} />} title="Father Christmas"
              text={beaten[GUEST_ID] !== undefined ? 'You beat him. Play him again before he goes.' : 'Here until 5 January. Beat him to keep a Santa hat.'} href="#/new/family" />
            <ModeCard art={<ArtTree />} title="Twelve days of cribbage" text={twelveText} href="#/twelve" />
          </div>
        </Section>
      )}

      <Section title="Play">
        <div className="stack" style={{ gap: 'var(--s2)' }}>
          <ModeCard art={<ArtOnline />} {...ONLINE} href="#/online" />
          <ModeCard art={<ArtLocal />} {...LOCAL} href="#/new/local" />
          <ModeCard art={<ArtBot />} {...COMPUTER} href="#/new/bot" accent />
          <ModeCard art={<Avatar profile={{ name: '', avatar: `preset:${nextUp}` }} size={52} />} title="Play the family" text={familyText} href="#/new/family" />
          {data.skunks.beaten === null
            ? <ModeCard art={<span className="mystery" aria-hidden>?</span>} title="Locked" text="Nobody will say why." onClick={() => toast('It will not open.')} />
            : <ModeCard art={<Avatar profile={{ name: '', avatar: `preset:${SKUNKS_ID}` }} size={52} />} title={OPPONENTS[SKUNKS_ID].name} text={OPPONENTS[SKUNKS_ID].says} href="#/new/skunks" />}
          <ModeCard art={<ArtBoard />} {...BOARD} href="#/board" />
          {!festive && <ModeCard art={<Trophy size={40} />} title="Family cup" text="A tournament for the whole table. 3 to 8 players." href="#/cup" />}
        </div>
      </Section>

      {!wide && recentGames}
      </div>
      </div>
    </Page>
  )
}
