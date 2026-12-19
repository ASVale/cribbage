import { useMemo, useState, type FormEvent } from 'react'
import { sameSide } from '../../engine/sides'
import type { GameRecord, PlayerProfile } from '../../engine/types'
import { iWon, opponentsOf, partnersOf } from '../../store/mine'
import { trophyHolder } from '../../store/league'
import type { Friend } from '../../store/types'
import { useCribName } from '../cribName'
import { Avatar, Icon, Sheet } from '../kit'
import {
  addFriend, quickStats, friendCode, friendUrl, parseFriendCode, removeFriend, useAppData,
} from './deps'
import { challenge } from './Online'
import { TrophyCard } from './League'
import { Empty, fixed, go, Page, pct, Section, signed, Tile, TopBar } from './parts'
import { Qr } from './Qr'
import { RecordRow } from './records'
import { copy, shareOrCopy, toast } from './toast'
import { Trophy } from './Trophy'

const ALL = { mode: 'all', players: 'all', days: 'all' } as const

function streakText(n: number) {
  if (Math.abs(n) < 2) return ''
  return n > 0 ? ` · Won ${n} in a row` : ` · Lost ${-n} in a row`
}

export function Friends({ adding }: { adding?: PlayerProfile | null }) {
  const data = useAppData()
  const [sheet, setSheet] = useState<'mine' | 'code' | null>(null)
  const [pending, setPending] = useState(adding ?? null)
  const rows = useMemo(() => data.friends.map(f => ({ f, s: quickStats(data.records, { ...ALL, opponentId: f.id }) }))
    .sort((a, b) => b.s.games - a.s.games || a.f.name.localeCompare(b.f.name)), [data.friends, data.records])
  const known = pending && data.friends.some(f => f.id === pending.id)
  const holder = useMemo(() => trophyHolder(data.records, data.profile?.id ?? '')?.key, [data.records, data.profile])

  return (
    <Page>
      <TopBar title="Friends" />
      <div className="row">
        <button className="btn primary grow" onClick={() => setSheet('code')}><Icon name="user_plus" size={20} />Add friend</button>
        <button className="btn grow" onClick={() => setSheet('mine')}><Icon name="qr" size={20} />My code</button>
      </div>

      <TrophyCard />

      {rows.length === 0 ? (
        <Empty icon="friends" title="No friends yet" text="Swap codes with someone, or tap Add friend after an online game. Their record with you shows up here.">
          <button className="btn wide" onClick={() => setSheet('mine')}><Icon name="share" size={20} />Share my code</button>
        </Empty>
      ) : (
        <div className="list">
          {rows.map(({ f, s }) => (
            <div key={f.id} className="row" style={{ gap: 0, background: 'var(--surface)' }}>
              <a className="list-row grow" href={`#/friend/${encodeURIComponent(f.id)}`}>
                <Avatar profile={f} size={44} />
                <span className="grow">
                  <span className="row-title">{f.name}{holder === f.id && <> <Trophy size={16} label="Holds the family trophy" /></>}</span>
                  <span className="row-sub one-line">{s.games ? `${s.wins} won, ${s.losses} lost${streakText(s.streak)}` : 'No games yet'}</span>
                </span>
                {s.games > 0 && <span className="row-end"><strong>{pct(s.winRate)}</strong>win rate</span>}
              </a>
              <button className="icon-btn" style={{ marginRight: 'var(--s2)' }} onClick={() => challenge(f.id)} aria-label={`Challenge ${f.name}`}>
                <Icon name="swords" size={22} />
              </button>
            </div>
          ))}
        </div>
      )}

      <MyCodeSheet open={sheet === 'mine'} onClose={() => setSheet(null)} />
      <AddSheet open={sheet === 'code'} onClose={() => setSheet(null)} onFound={p => { setSheet(null); setPending(p) }} />
      <Sheet open={!!pending} onClose={() => { setPending(null); go('#/friends') }} title={known ? 'Already friends' : 'Add this friend?'}>
        {pending && (
          <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
            <Avatar profile={pending} size={72} />
            <h2>{pending.name}</h2>
            {known
              ? <p className="dim">{pending.name} is already on your list.</p>
              : <p className="dim">Games with {pending.name} will count towards your record together.</p>}
            {pending.id === data.profile?.id
              ? <p className="field-error">That is your own code.</p>
              : !known && <button className="btn primary wide" onClick={() => { addFriend(pending); toast(`${pending.name} added`); setPending(null); go('#/friends') }}>Add friend</button>}
          </div>
        )}
      </Sheet>
    </Page>
  )
}

function MyCodeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useAppData()
  const me = data.profile!
  const code = friendCode(me)
  const url = friendUrl(me)
  return (
    <Sheet open={open} onClose={onClose} title="My friend code">
      <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        <p className="dim">Let a friend scan this with their phone camera, or send the link.</p>
        <Qr text={url} label="QR code with your friend link" />
        <button className="btn ghost wide" onClick={() => copy(code)} style={{ fontFamily: 'ui-monospace, monospace', wordBreak: 'break-all', whiteSpace: 'normal', minHeight: 48 }}>
          {code}<Icon name="copy" size={18} />
        </button>
        <button className="btn primary wide" onClick={() => shareOrCopy({ title: 'Cribbage', text: `Add me as a friend on Cribbage.`, url })}>
          <Icon name="share" size={20} />Share link
        </button>
      </div>
    </Sheet>
  )
}

function AddSheet({ open, onClose, onFound }: { open: boolean; onClose: () => void; onFound: (p: PlayerProfile) => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = parseFriendCode(text)
    if (!p) { setError('That code was not recognised. Copy the whole code or link and try again.'); return }
    setText(''); setError(''); onFound(p)
  }
  return (
    <Sheet open={open} onClose={onClose} title="Add a friend">
      <form className="stack" onSubmit={submit} noValidate>
        <label className="field-label" htmlFor="fcode" style={{ marginBottom: -4 }}>Friend code or link</label>
        <input id="fcode" className="field" value={text} onChange={e => { setText(e.target.value); setError('') }}
          autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Paste it here" aria-describedby="fcode-help" />
        <p id="fcode-help" className={error ? 'field-error' : 'dim small'}>{error || 'Your friend finds it under Friends, My code. Scanning their QR code with your camera also works.'}</p>
        <button className="btn primary wide" type="submit" disabled={!text.trim()}>Find friend</button>
      </form>
    </Sheet>
  )
}

export function FriendPage({ id }: { id: string }) {
  const data = useAppData()
  const cn = useCribName()
  const friend = data.friends.find(f => f.id === id)
  const [confirm, setConfirm] = useState(false)
  const s = useMemo(() => quickStats(data.records, { ...ALL, opponentId: id }), [data.records, id])
  // Head to head is only games where they were on another side. Games as partners are counted apart.
  const together = useMemo(() => data.records.filter(r => opponentsOf(r).some(x => x.id === id))
    .sort((a, b) => b.endedAt - a.endedAt), [data.records, id])
  const partnered = useMemo(() => data.records.filter(r => partnersOf(r).some(x => x.id === id)).length, [data.records, id])
  const games = together.slice(0, 10)
  const myWins = together.filter(iWon).length
  const theirWins = together.filter(r => winsFor(r, id)).length

  if (!friend) return (
    <Page><TopBar title="Friend" back="#/friends" />
      <Empty icon="friends" title="Not on your list" text="This friend was removed."><a className="btn wide" href="#/friends">Back to friends</a></Empty>
    </Page>
  )

  return (
    <Page>
      <TopBar title={friend.name} back="#/friends" />
      <div className="friend-head">
        <Avatar profile={friend} size={88} ring="var(--green)" />
        <p className="dim small">Friends since {new Date(friend.addedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
      </div>

      <H2H me={data.profile!} friend={friend} wins={myWins} losses={theirWins} partnered={partnered} />
      <button className="btn primary big wide" onClick={() => challenge(friend.id)}><Icon name="swords" size={22} />Challenge</button>

      {s.games > 0 ? (
        <>
          <div className="tiles">
            <Tile label="Win rate" value={pct(s.winRate)} sub={`${s.games} games`} />
            <Tile label="Streak" value={s.streak > 0 ? `W${s.streak}` : s.streak < 0 ? `L${-s.streak}` : '0'} sub={`Best ${s.bestStreak}`} />
            <Tile label="Avg. margin" value={signed(s.avgMargin, 0)} sub="points a game" />
          </div>
          <Section title="Averages">
            <div className="kv">
              <div><span>Hand</span><span>{fixed(s.avgHand)}</span></div>
              <div><span>{cn('Crib')}</span><span>{fixed(s.avgCrib)}</span></div>
              <div><span>Pegging a deal</span><span>{fixed(s.avgPeg)}</span></div>
              <div><span>Skunks given / taken</span><span>{s.skunksGiven} / {s.skunksTaken}</span></div>
              <div><span>Biggest win</span><span>{s.biggestWin ?? '–'}</span></div>
            </div>
          </Section>
          <Section title="Recent games">
            <div className="list">{games.map(r => <RecordRow key={r.id} r={r} />)}</div>
          </Section>
        </>
      ) : (
        <Empty icon="cards" title="No games together yet" text={`Challenge ${friend.name}, or seat them in a game on this phone.`} />
      )}

      <button className="btn ghost wide" style={{ color: '#ff8a7f' }} onClick={() => setConfirm(true)}><Icon name="trash" size={20} />Remove friend</button>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={`Remove ${friend.name}?`}>
        <div className="stack">
          <p className="dim">Your past games stay in your stats. You can add {friend.name} again with their code.</p>
          <button className="btn danger wide" onClick={() => { removeFriend(friend.id); go('#/friends') }}>Remove</button>
          <button className="btn wide" onClick={() => setConfirm(false)}>Keep</button>
        </div>
      </Sheet>
    </Page>
  )
}

/** Whether the side that won includes this person (on a seat or sharing one). */
const winsFor = (r: GameRecord, id: string) =>
  r.seats.some((s, i) => (s.id === id || s.mate?.id === id) && sameSide(r.config, i, r.winner))

function H2H({ me, friend, wins, losses, partnered }: { me: PlayerProfile; friend: Friend; wins: number; losses: number; partnered: number }) {
  return (
    <div className="panel stack">
      <div className="h2h">
        <span className="stack" style={{ alignItems: 'center', gap: 4 }}><Avatar profile={me} size={40} /><span className="small">You</span></span>
        <span className="h2h-score" aria-label={`You ${wins}, ${friend.name} ${losses}`}>{wins}<span className="dim"> : </span>{losses}</span>
        <span className="stack" style={{ alignItems: 'center', gap: 4 }}><Avatar profile={friend} size={40} /><span className="small" style={{ maxWidth: 90, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{friend.name}</span></span>
      </div>
      {wins + losses > 0 && (
        <div className="bar-split" aria-hidden>
          <span style={{ flex: Math.max(wins, 0.0001) }} /><span style={{ flex: Math.max(losses, 0.0001) }} />
        </div>
      )}
      <p className="dim small" style={{ textAlign: 'center' }}>Head to head, games won</p>
      {partnered > 0 && <p className="dim small" style={{ textAlign: 'center' }}>Played together: {partnered}</p>}
    </div>
  )
}
