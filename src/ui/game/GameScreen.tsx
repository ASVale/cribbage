import { isFestive } from '../festive'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { byRank, cardName } from '../../engine/score'
import { sameSide, sideCount, sideOf } from '../../engine/sides'
import type { Action, Card, GameEvent, GameView, PlayerProfile } from '../../engine/types'
import type { GameSession, SessionSnapshot } from '../../net/types'
import { useAppData } from '../../store/store'
import { cribNamed } from '../cribName'
import { Board, boardShape } from '../board/Board'
import { PlayingCard } from '../cards/PlayingCard'
import { buzz, hush, play } from '../feedback'
import { CountPanel } from './CountPanel'
import { CutPanel } from './CutPanel'
import { GameOver } from './GameOver'
import {
  afterCount, chooseSeat, emoteText, isPrivate, latestView, missedCombos, myTeamName, othersFrom, pegPrompt, seatName, shuffleOf, sideColour,
  throwCount, throwLabel, waitText,
} from './model'
import { MomentLayer, momentsIn, type Moment } from './Moments'
import { versusMoment } from './talk'
import { beanHatOn } from '../kit/decor'
import { THIRTY_ONE_FAST_MS, THIRTY_ONE_MS, useHeld31 } from './hold31'
import { clearFlights, flipFrom, flipIn, flyClone, motionScale, shake } from './motion'
import { Bubble, Faces, IconButton, SeatChip, SideScores, type BubbleData, type SeatLayout } from './parts'
import { EmoteSheet, MenuSheet } from './Sheets'
import { ShufflePanel } from './ShufflePanel'
import { BAD_CLAIM, describeEvent, tallyPhrase, tallyRows } from './speech'
import { Table } from './Table'
import { useWakeLock } from '../wakeLock'
import { useWide, WIDE_SCALE } from '../wide'
import './game.css'

interface GameScreenProps {
  session: GameSession
  onExit: () => void
  onAddFriend?: (p: PlayerProfile) => void
}

/** Size of an element, kept up to date with a ResizeObserver. */
function useSize<T extends HTMLElement>(): [(el: T | null) => void, { w: number; h: number }] {
  const [size, setSize] = useState({ w: 0, h: 0 })
  const obs = useRef<ResizeObserver | null>(null)
  const ref = useCallback((el: T | null) => {
    obs.current?.disconnect()
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      setSize(s => (Math.abs(s.w - r.width) < 1 && Math.abs(s.h - r.height) < 1 ? s : { w: r.width, h: r.height }))
    }
    measure()
    obs.current = new ResizeObserver(measure)
    obs.current.observe(el)
  }, [])
  return [ref, size]
}

/** Done, Can't go and Continue ignore taps this long after their step appears, so a double tap cannot finish the next step. */
export const SETTLE_MS = 600
/** How long the words for points pegged in play stay up before the number takes their place. */
const PEG_WORDS_MS = 1300
/** A button that would throw points away waits this long after it appears: two taps in a row cannot both count. */
export const ASK_MS = 1200

const ACTIVE_PHASES = new Set(['discard', 'cutStarter', 'heels', 'play', 'count', 'muggins'])

/** The whole game, from cut for deal to the result and review, with celebrations on top. */
export function GameScreen(props: GameScreenProps) {
  // Held outside the game itself so a celebration carries on when the screen under it changes.
  const [queue, setQueue] = useState<Moment[]>([])
  const add = useCallback((m: Moment[]) => setQueue(q => [...q, ...m]), [])
  const next = useCallback(() => setQueue(q => q.slice(1)), [])
  const now = queue[0] ?? null
  useEffect(() => {
    if (!now || now.kind === 'win') return
    play(now.kind === 'perfect' ? 'perfect' : now.kind === 'versus' ? 'turn' : 'big')
    buzz('heavy')
  }, [now])
  useEffect(() => hush, [])
  return <>
    <Game {...props} onMoments={add} cardUp={now?.kind === 'hand' || now?.kind === 'perfect'} covered={now !== null} />
    <MomentLayer moment={now} onDone={next} />
  </>
}

function Game({ session, onExit, onAddFriend, onMoments, cardUp, covered }: GameScreenProps & { onMoments: (m: Moment[]) => void; cardUp: boolean; covered: boolean }) {
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot)
  const { settings } = useAppData()
  const k = motionScale(settings.speed)
  // A tablet held sideways: the board stands on end beside the table, and cards and faces are drawn larger.
  const wide = useWide()
  const big = wide ? WIDE_SCALE : 1

  // Pass-and-play: which seat is shown, and whose private cards were last revealed.
  const [shown, setShown] = useState(() => snap.mySeats[0] ?? 0)
  const [privateSeat, setPrivateSeat] = useState<number | null>(() => snap.mySeats[0] ?? null)
  const latest = latestView(snap)
  const seat = chooseSeat(snap, shown)
  useEffect(() => { if (seat !== shown) setShown(seat) }, [seat, shown])
  // A 31 stays on the table for a moment before the screen moves on: see useHeld31.
  const view: GameView | null = useHeld31(snap.views[seat] ?? latest, settings.speed === 'fast' ? THIRTY_ONE_FAST_MS : THIRTY_ONE_MS)
  const multi = snap.mySeats.length > 1
  // The deck is shuffled before the cut for deal and before every deal after the first. It is the ritual only:
  // it changes what this phone shows and nothing about the game, so every phone does its own.
  const [shuf, setShuf] = useState<{ key: string; dealer: number | null } | null>(null)
  const wantShuffle = settings.shuffle && k > 0 && typeof document.body.animate === 'function'
  /** A deal has arrived and its cards have still to fly out, once the shuffle is over. */
  const dealWaiting = useRef(false)
  // The deck is shuffled in the open, before the phone is passed on.
  const cover = !!view && multi && isPrivate(view) && seat !== privateSeat && view.phase !== 'gameOver' && !shuf
  const me = view?.seat ?? seat
  // A player's thrown cards must not still be flying, face up, when the phone is passed on.
  useLayoutEffect(() => { if (cover) clearFlights() }, [cover])

  // Selection, keyed to the step it belongs to so it clears itself when the step changes.
  const selKey = view ? `${view.id}:${me}:${view.phase}:${view.dealNo}:${view.claim?.seat}:${view.claim?.item}:${view.claim?.claimed.length}:${view.claim?.taken[me]?.length}:${view.played.length}` : ''
  const [selState, setSelState] = useState<{ key: string; cards: Card[] }>({ key: '', cards: [] })
  const sel = selState.key === selKey ? selState.cards : []

  // When the current step (not each claim within it) first appeared.
  const stepKey = view ? `${view.id}:${view.dealNo}:${view.phase}:${view.claim?.seat}:${view.claim?.item}:${me}:${view.pegAction}` : ''
  const step = useRef({ key: '', at: 0 })
  const [settled, setSettled] = useState(true)
  // The step on which Done was pressed with nothing scored. Only the press after that gives the hand up.
  const [bare, setBare] = useState('')
  // Being asked "are you sure" is a step of its own, with a longer wait, whether this screen asked or the game did.
  const asking = view?.phase === 'count' && (bare === stepKey || !!view.claim?.warned)
  const holdKey = `${stepKey}:${asking}`
  const holdMs = asking ? ASK_MS : SETTLE_MS
  useLayoutEffect(() => {
    // Keyed on the step, not on effect runs, so StrictMode's second run still sets a timer.
    if (step.current.key !== holdKey) step.current = { key: holdKey, at: Date.now() }
    const left = holdMs - (Date.now() - step.current.at)
    if (left <= 0) { setSettled(true); return }
    setSettled(false)
    const t = window.setTimeout(() => setSettled(true), left)
    return () => clearTimeout(t)
  }, [holdKey, holdMs])
  const settling = () => Date.now() - step.current.at < holdMs

  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null)
  const [bubbles, setBubbles] = useState<Record<number, BubbleData>>({})
  const [say, setSay] = useState('')
  const [menu, setMenu] = useState(false)
  const [emotes, setEmotes] = useState(false)
  const [cutShow, setCutShow] = useState<{ cuts: (Card | null)[]; dealer: number } | null>(null)

  const seatEls = useRef(new Map<number, HTMLElement>())
  const deckEl = useRef<HTMLElement | null>(null)
  const cribEl = useRef<HTMLElement | null>(null)
  const handEl = useRef<HTMLDivElement | null>(null)
  const origins = useRef(new Map<Card, DOMRect>())
  const throwClones = useRef<{ node: Element; rect: DOMRect }[]>([])
  const bubbleN = useRef(0)
  /** When this phone last acted. A move on its seat that it did not make was made by the person sharing the seat. */
  const actedAt = useRef(0)
  const timers = useRef(new Map<string, number>())
  // What a tap does changes with every step, but the cards are handed the same functions throughout, so that
  // selecting one card does not draw all the others again.
  const tapNow = useRef<{ hand: (c: Card) => void; pick: (c: Card) => void; cut: (i: number) => void }>({ hand() {}, pick() {}, cut() {} })
  const tapHand = useCallback((c: Card) => tapNow.current.hand(c), [])
  const tapPick = useCallback((c: Card) => tapNow.current.pick(c), [])
  const tapCut = useCallback((i: number) => tapNow.current.cut(i), [])

  const [midRef, mid] = useSize<HTMLDivElement>()
  const [handRef, handSize] = useSize<HTMLDivElement>()
  const setHand = useCallback((el: HTMLDivElement | null) => { handEl.current = el; handRef(el) }, [handRef])

  useWakeLock(!!view && view.phase !== 'gameOver')

  const later = useCallback((key: string, ms: number, fn: () => void) => {
    const old = timers.current.get(key)
    if (old) clearTimeout(old)
    timers.current.set(key, window.setTimeout(() => { timers.current.delete(key); fn() }, ms))
  }, [])
  useEffect(() => () => timers.current.forEach(t => clearTimeout(t)), [])

  const bubble = useCallback((s: number, text: string, kind: BubbleData['kind'], ms = 2200, emote?: BubbleData['emote']) => {
    const key = ++bubbleN.current
    setBubbles(b => ({ ...b, [s]: { key, text, kind, emote } }))
    later(`bubble${s}`, ms, () => setBubbles(b => { const n = { ...b }; if (n[s]?.key === key) delete n[s]; return n }))
  }, [later])

  const showMsg = useCallback((text: string) => {
    setMsg({ text, key: Date.now() })
    later('msg', 3200, () => setMsg(null))
  }, [later])

  // ---- Events: each one animates once, in order; on first sight (or rejoin) jump straight to the current state.
  const lastN = useRef<{ id: string; n: number } | null>(null)
  const prevWaiting = useRef<boolean>(false)
  useLayoutEffect(() => {
    if (!latest) return
    const maxN = latest.events.reduce((m, e) => Math.max(m, e.n), -1)
    const seen = lastN.current
    // Banter before a new game, also after a rematch, but not when coming back to a game already under way.
    if (seen?.id !== latest.id && latest.phase === 'cutForDeal' && latest.cuts.every(c => c === null)) {
      // Nobody mentions beans while Alex's picture wears another hat.
      const versus = versusMoment(latest, snap.mySeats, beanHatOn(latest.seats.flatMap(s => (s.mate ? [s, s.mate] : [s]))))
      if (versus?.kind === 'versus') {
        onMoments([versus])
        setSay(cribNamed(versus.lines.filter(l => l.text).map(l => `${l.profile.name}: ${l.text}`).join(' ')))
      }
      if (wantShuffle) setShuf({ key: `${latest.id}:0`, dealer: null })
    }
    if (!seen) { lastN.current = { id: latest.id, n: maxN }; return }
    const from = seen.id === latest.id ? seen.n : -1
    const fresh = latest.events.filter(e => e.n > from)
    lastN.current = { id: latest.id, n: Math.max(from, maxN) }
    if (!fresh.length) return
    const words: string[] = []
    fresh.forEach((e, i) => {
      const t = describeEvent(e, latest, [me])
      if (t) words.push(t)
      handleEvent(e, i)
    })
    if (words.length) setSay(cribNamed(words.slice(-3).join(' ')))
    const moments = momentsIn(fresh, latest, snap.mySeats, isFestive(), beanHatOn(latest.seats.flatMap(s => (s.mate ? [s, s.mate] : [s]))))
    if (moments.length) onMoments(moments)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest?.id, latest?.rev])

  function handleEvent(e: GameEvent, i: number) {
    if (!view || !latest) return
    const v = snap.views[me] ?? latest
    const seatRect = (s: number) => seatEls.current.get(s)?.getBoundingClientRect()
    // Two people share this seat and the other one moved: say who did what, on our own chip.
    const mate = !multi && 'seat' in e && e.seat === me && Date.now() - actedAt.current > 2500 ? view.seats[me]?.mate : undefined
    if (mate) {
      const did = e.type === 'played' ? `${mate.name} played the ${cardName(e.card)}`
        : e.type === 'discarded' ? `${mate.name} threw for you both`
        : e.type === 'claimed' && latest.phase !== 'play' ? `${mate.name}: ${tallyPhrase(tallyRows(e.combos))}` : null
      if (did) later(`mate${e.n}`, 40, () => bubble(me, did, 'say', 2800))
    }
    switch (e.type) {
      case 'cutForDeal':
        play('card')
        flipIn(document.querySelector(`[data-cut-seat="${e.seat}"] .pc`), k)
        break
      case 'recut':
        showMsg('A tie. Cut again.')
        break
      case 'dealerChosen': {
        const cuts: (Card | null)[] = latest.seats.map(() => null)
        for (const x of latest.events) if (x.type === 'cutForDeal' && x.n <= e.n) cuts[x.seat] = x.card
        setCutShow({ cuts, dealer: e.seat })
        later('cut', 2600, () => setCutShow(null))
        break
      }
      case 'deal':
        // The first deal follows the cut for deal, when the deck has just been shuffled.
        if (wantShuffle && latest.dealNo > 1) {
          dealWaiting.current = true
          setShuf({ key: `${latest.id}:${latest.dealNo}`, dealer: latest.dealer })
        } else dealOut()
        break
      case 'discarded': {
        play('card')
        const to = cribEl.current?.getBoundingClientRect()
        if (!to || cover) { throwClones.current = []; break }
        if (e.seat === me && throwClones.current.length) {
          throwClones.current.forEach((c, j) => flyClone(c.node, c.rect, to, k, { delay: j * 60, rotate: 12 }))
          throwClones.current = []
        } else {
          const from = seatRect(e.seat)
          const back = document.querySelector(`[data-seat-backs="${e.seat}"] .pc`) ?? document.querySelector('.crib .pc, .deck .pc')
          if (from && back) for (let j = 0; j < e.count; j++) {
            const r = new DOMRect(from.left + from.width / 2 - 12, from.top + from.height / 2 - 17, 24, 34)
            flyClone(back, r, to, k, { delay: j * 70, rotate: 10 })
          }
        }
        break
      }
      case 'starter':
        play('card')
        flipIn(document.querySelector('[data-starter]'), k, 60)
        break
      case 'played': {
        play('card')
        const el = document.querySelector(`[data-pile-card="${e.card}"]`)
        const from = origins.current.get(e.card) ?? seatRect(e.seat)
        origins.current.delete(e.card)
        if (el && from) flipFrom(el.firstElementChild ?? el, from, k, { duration: 360, rotate: e.seat === me ? 0 : -10 })
        break
      }
      case 'go':
        bubble(e.seat, "Can't go", 'go', 1800)
        break
      case 'claimed': {
        play('score')
        // Pegging scores itself, so the player's own pegging points get a bubble too; counted ones are shown in the count.
        const pegged = latest.events.some(x => x.n === e.n + 1 && x.type === 'points' && x.reason === 'peg')
        if (e.seat !== me || pegged || v.phase === 'heels' || e.combos[0]?.kind === 'heels') bubble(e.seat, tallyPhrase(tallyRows(e.combos)), 'say', 2600)
        break
      }
      case 'points':
        if (e.points > 0) {
          const why = e.reason === 'muggins' ? ' muggins' : e.reason === 'heels' ? ' heels' : ''
          // A seat shows one bubble at a time. Points pegged in play come with words ("Thirty-one for two"), so the
          // number waits until the words have been read; it used to replace them after a quarter of a second.
          const words = e.reason === 'peg' && latest.events.some(x => x.n === e.n - 1 && x.type === 'claimed' && x.seat === e.seat)
          later(`pts${e.seat}${e.n}`, words ? PEG_WORDS_MS : 120 * i, () => bubble(e.seat, `+${e.points}${why}`, 'points', 1800))
        }
        break
      case 'badClaim':
        if (snap.mySeats.includes(e.seat)) {
          play('bad')
          buzz('light')
          showMsg(BAD_CLAIM[e.reason])
          shake(document.querySelector('.count-cards, .pile, .gs-hand-cards'), k || 1)
        }
        break
      case 'gameOver':
        play(snap.mySeats.some(s => sameSide(latest.config, e.winner, s)) ? 'win' : 'lose')
        buzz('heavy')
        break
    }
  }

  /** The cards fly from the deck to the hand. */
  function dealOut() {
    play('card')
    const deck = deckEl.current?.getBoundingClientRect()
    if (deck) handEl.current?.querySelectorAll('[data-hand-card]').forEach((el, j) => flipFrom(el, deck, k, { delay: 70 * j, duration: 420, rotate: -8 }))
  }
  // Once the shuffle is over the table is back, and the deal that was waiting goes out.
  useLayoutEffect(() => {
    if (shuf || !dealWaiting.current) return
    dealWaiting.current = false
    dealOut()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shuf])
  const shuffled = useCallback(() => setShuf(null), [])

  // Your turn: a soft chime and tap, once per change.
  useEffect(() => {
    if (!view) return
    const mine = view.waitingFor.includes(me) && (view.phase === 'play' || view.phase === 'count' || view.phase === 'cutStarter')
    if (mine && !prevWaiting.current) { play('turn'); buzz('light') }
    prevWaiting.current = mine
  }, [view, me])

  // Emote bubbles: only ones that arrive while the screen is open.
  const emoteSeen = useRef(snap.emotes.map(e => e?.n ?? 0))
  useEffect(() => {
    snap.emotes.forEach((e, s) => {
      if (e && e.n > (emoteSeen.current[s] ?? 0)) {
        emoteSeen.current[s] = e.n
        play('pop')
        bubble(s, emoteText(e.emote), 'emote', 2600, e.emote)
      }
    })
  }, [snap.emotes, bubble])

  // The host turned down an action (online): say so.
  const noticeSeen = useRef(snap.notice?.n ?? 0)
  useEffect(() => {
    if (snap.notice && snap.notice.n > noticeSeen.current) {
      noticeSeen.current = snap.notice.n
      throwClones.current = []
      play('bad')
      showMsg(snap.notice.error)
    }
  }, [snap.notice, showMsg])

  // Reveal: carry on by itself after a moment if nothing was missed.
  const revealClean = !!view && view.phase === 'reveal' && !missedCombos(view).length && !view.claim?.taken.some(t => t.length)
  const myPendingAcks = view?.phase === 'reveal' ? snap.mySeats.filter(s => view.claim?.pending.includes(s)) : []
  const ackAll = useCallback((manual?: boolean) => {
    if (manual && Date.now() - step.current.at < SETTLE_MS) return
    const v = latestView(session.getSnapshot())
    for (const s of session.getSnapshot().mySeats) if (v?.phase === 'reveal' && v.claim?.pending.includes(s)) session.act(s, { type: 'ack' })
  }, [session])
  useEffect(() => {
    if (!revealClean || !myPendingAcks.length) return
    const t = window.setTimeout(ackAll, settings.speed === 'fast' ? 2500 : 4000)
    return () => clearTimeout(t)
  }, [revealClean, myPendingAcks.length, view?.rev, ackAll, settings.speed])

  // ---- Actions
  const act = (a: Action, s = me) => {
    actedAt.current = Date.now()
    const err = session.act(s, a)
    if (err) showMsg(err)
    return err
  }
  const toggle = (c: Card, max = 99) => {
    play('tap')
    const cards = sel.includes(c) ? sel.filter(x => x !== c) : [...sel, c].slice(-max)
    setSelState({ key: selKey, cards })
  }

  // ---- Render
  if (!view) {
    return (
      <div className="gs gs-center">
        {snap.status === 'failed'
          ? <><h2>Could not connect</h2><p className="dim">{failText(snap)}</p><button className="btn primary" onClick={() => { session.leave(); onExit() }}>Back</button></>
          : <><div className="spinner" aria-hidden /><p className="dim">{snap.status === 'reconnecting' ? 'Reconnecting' : 'Connecting'}</p>
            <button className="btn ghost" onClick={() => { session.leave(); onExit() }}>Cancel</button></>}
      </div>
    )
  }

  const leave = () => { session.leave(); onExit() }

  if (cover) {
    const who = view.seats[seat]
    const name = seatName(view, seat)
    const partner = sideCount(view.config) < view.config.players
    return (
      <div className="gs gs-cover">
        <Faces seat={who} size={96} ring={sideColour(view, seat)} />
        <h1>Pass to {name}</h1>
        <p className="dim">Only {name} should look at the next screen{partner ? ', not even a partner' : ''}.</p>
        <button type="button" className="btn primary big" autoFocus onClick={() => { play('tap'); setPrivateSeat(seat) }}>{who.mate ? `We are ${name}` : `I am ${name}`}</button>
      </div>
    )
  }

  if (view.phase === 'gameOver') {
    return (
      <div className="gs gs-over">
        <GameOver view={view} me={me} snap={snap} wait={cardUp} onRematch={() => session.requestRematch()} onExit={leave} onAddFriend={onAddFriend} />
        <div className="sr-only" aria-live="polite">{say}</div>
      </div>
    )
  }

  const phase = view.phase
  const waiting = view.waitingFor.includes(me)
  const others = othersFrom(view, me)
  const claim = view.claim
  const countPhase = phase === 'count' || phase === 'muggins' || phase === 'reveal'
  const showCut = phase === 'cutForDeal' || !!cutShow
  const pegAct = view.pegAction
  const canCut = phase === 'cutStarter' && waiting
  const canHeels = phase === 'heels' && waiting
  const need = throwCount(view, me)
  // Two people share this seat: either of them may play it.
  const mate = view.seats[me]?.mate
  const pairs = sideCount(view.config) < view.config.players

  // Card sizes from the space available.
  const tableH = Math.max(120, mid.h - handSize.h)
  const roomy = mid.w >= 360 && tableH >= 300
  // On a wide screen the deck, the pile and the crib keep together in the middle of the felt.
  const tableW = wide ? Math.min(mid.w, 820) : mid.w
  // With four or more at the table a line under the pile says who laid the last card: it needs room of its own, and the
  // prompt over the pile must still clear the count.
  const lastLine = view.config.players > 3 || !!view.seats.some(s => s.mate) ? 84 : 0
  // On a wide screen the height is what limits the cards, and the count and the prompt are larger: they take this much.
  const reserve = wide ? (lastLine ? 165 : 130) : 34 + lastLine
  const tw = Math.round(Math.max(42, Math.min((roomy ? 92 : 74) * big, (tableH - reserve) / 1.4 / 1.12, tableW / (roomy ? 4.6 : 5.4))))
  const handCards = [...view.hand].sort(byRank)
  const n = Math.max(handCards.length, 4)
  const handW = wide ? Math.min(handSize.w, 860) : handSize.w
  // Four cards always sit side by side; five or six overlap.
  const hw = Math.round(Math.max(48, Math.min(98 * big, (handSize.h - 24) / 1.4, (handW - 16) / (1 + (n - 1) * 0.72), (handW - 34) / 4)))
  const hstep = handCards.length > 1 ? Math.min(hw * 1.07, (handW - 16 - hw) / (handCards.length - 1)) : 0

  const onHandTap = (c: Card) => {
    if (phase === 'discard' && waiting) return toggle(c, need)
    if (pegAct === 'play') {
      const el = handEl.current?.querySelector(`[data-hand-card="${c}"] .pc`)
      if (el) origins.current.set(c, el.getBoundingClientRect())
      buzz('light')
      act({ type: 'play', card: c })
    }
  }
  tapNow.current = {
    hand: onHandTap, pick: c => toggle(c),
    cut: i => act({ type: phase === 'cutForDeal' ? 'cutForDeal' : 'cutStarter', index: i }),
  }
  const handTappable = (c: Card) => (phase === 'discard' && waiting) || (pegAct === 'play' && view.playable.includes(c))

  const throwCards = () => {
    throwClones.current = sel.map(c => {
      const el = handEl.current?.querySelector(`[data-hand-card="${c}"] .pc`)
      return el ? { node: el, rect: el.getBoundingClientRect() } : null
    }).filter((x): x is { node: Element; rect: DOMRect } => !!x)
    buzz('light')
    if (act({ type: 'discard', cards: sel })) throwClones.current = []
  }
  const score = () => { if (sel.length) act({ type: 'claim', cards: sel }) }
  // My own hand or crib, with nothing scored from it yet.
  const nothing = phase === 'count' && claim?.seat === me && !claim.claimed.length
  const unscored = nothing && (bare === stepKey || !!claim?.warned)
  const done = () => {
    if (settling()) return
    play('tap')
    // Where missed points are simply lost, Done with nothing scored asks once first: a crib is easily taken for the
    // hand just counted. It asks whether or not there are points to find, so it gives nothing away.
    if (nothing && view.config.scoring !== 'warn' && bare !== stepKey) { setBare(stepKey); return }
    act({ type: 'finish' })
  }

  const pegStep = () => {
    if (settling()) return
    play('tap')
    if (pegAct === 'go' || pegAct === 'last') act({ type: pegAct })
  }

  // Prompt over the table.
  let prompt: string | null = null
  if (canCut) prompt = 'Hold the deck and slide to cut the starter'
  else if (canHeels) prompt = 'His heels: tap the jack'
  else if (phase === 'discard' && need === 0 && view.hand.length) prompt = 'You were dealt four this time. Nothing to throw.'
  else prompt = pegPrompt(view)

  const status = waitText(view, me)
  // Before the cut for deal anyone at this phone shuffles; after that, whoever deals.
  const shufMine = !!shuf && (shuf.dealer === null || snap.mySeats.includes(shuf.dealer))
  const bar = renderBar()

  function renderBar() {
    if (shuf) return <span className={`bar-status${shufMine ? ' is-you' : ''}`}>{shufMine ? 'Your shuffle' : ''}</span>
    if (showCut) return <span className="bar-status">{phase === 'cutForDeal' ? (waiting ? 'Your cut' : status) : ''}</span>
    if (phase === 'discard' && waiting) {
      const label = cribNamed(throwLabel(view!, me))
      return (
        <button type="button" className="btn primary bar-main" disabled={sel.length !== need} onClick={throwCards}>
          {sel.length === need ? label : `Pick ${need - sel.length === need ? need : need - sel.length} ${need - sel.length === 1 ? 'card' : 'cards'}`}
        </button>
      )
    }
    if (pegAct === 'go' || pegAct === 'last') {
      return <button type="button" className={`btn primary bar-main${settled ? '' : ' is-settling'}`} onClick={pegStep}>
        {pegAct === 'go' ? "Can't go" : 'Done'}
      </button>
    }
    if (pegAct === 'play') return <span className="bar-status is-you">{mate ? `You or ${mate.name} to play` : 'Your turn'}</span>
    if ((phase === 'count' && claim?.seat === me) || (phase === 'muggins' && claim?.pending.includes(me))) {
      return <>
        <button type="button" className={`btn bar-done${unscored ? ' is-ask' : ''}${settled ? '' : ' is-settling'}`} onClick={done}>{unscored ? 'Score nothing' : claim?.warned ? 'Finish' : 'Done'}</button>
        <button type="button" className="btn primary bar-main" disabled={!sel.length} onClick={score}>Score</button>
      </>
    }
    if (phase === 'reveal' && myPendingAcks.length) {
      return <button type="button" className={`btn primary bar-main${revealClean ? ' is-timer' : ''}${settled ? '' : ' is-settling'}`} onClick={() => ackAll(true)}
        style={{ ['--t' as string]: `${settings.speed === 'fast' ? 2.5 : 4}s` }}>{cribNamed(afterCount(view!, me))}</button>
    }
    if (canCut || canHeels) return <span className="bar-status is-you">{canCut ? 'Your cut' : 'Your heels'}</span>
    if (phase === 'discard' && need === 0 && view!.hand.length) return <span className="bar-status">{status ?? 'Nothing to throw'}</span>
    return <span className="bar-status">{status ?? ''}</span>
  }

  const lostSeats = view.seats.map((_, s) => snap.links[s] === 'lost')
  const layout: SeatLayout = others.length === 1 ? 'wide' : others.length === 2 ? 'compact' : 'stack'
  // Along a full top bar every pixel goes to the players: the reactions button moves down beside your own face.
  const emoteBelow = !wide && (layout === 'stack' || view.seats.some(x => !!x.mate))
  const emoteButton = (
    <IconButton label="Send a reaction" onClick={() => setEmotes(true)} className="gs-emote">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M4 5.5 H20 V16 H11 L6.5 20 V16 H4 Z" /><path d="M8.5 10.5 H8.6 M12 10.5 H12.1 M15.5 10.5 H15.6" strokeWidth="2.6" strokeLinecap="round" /></svg>
    </IconButton>
  )
  const midContent = shuf
    ? <ShufflePanel key={shuf.key} mine={shufMine} name={shuf.dealer === null ? null : view.seats[shuf.dealer].name}
      width={mid.w} height={mid.h} k={k} wait={covered || mid.w === 0} onDone={shuffled} big={big}
      by={shufMine || shuf.dealer === null ? null : shuffleOf(view.seats[shuf.dealer])} />
    : showCut
    ? <CutPanel view={view} me={me} width={mid.w} height={mid.h} cuts={cutShow?.cuts ?? view.cuts} dealer={cutShow?.dealer ?? null}
      canCut={phase === 'cutForDeal' && waiting} onCut={tapCut} big={big}
      note={msg?.text ?? null} onDone={() => setCutShow(null)} />
    : countPhase && claim
      ? <CountPanel view={view} me={me} width={mid.w} height={mid.h} selected={sel} onPick={tapPick} message={msg?.text ?? null} unscored={unscored} big={big} />
      : null

  return (
    <div className={`gs gs-p${view.config.players}${pairs ? ' is-pairs' : ''}`} data-phase={phase}
      // How wide the board is for its height when stood on end: the wide layout gives it a column of that shape.
      style={wide ? { ['--board-r' as string]: (1 / boardShape(view.config.target, view.config.players, !!view.config.pairs, true)).toFixed(4) } : undefined}>
      {snap.status === 'reconnecting' && <div className="gs-banner" role="status">Reconnecting to the game</div>}
      <header className="gs-top">
        <IconButton label="Game menu" onClick={() => setMenu(true)} className="gs-menu">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M4 7 H20 M4 12 H20 M4 17 H20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </IconButton>
        <div className={`gs-opps is-${layout}`}>
          {others.map((s, i) => (
            <SeatChip key={s} view={view} seat={s} me={me} layout={layout} big={big} right={others.length > 1 && i >= others.length / 2}
              score={!pairs} tag={pairs && sameSide(view.config, s, me) ? 'Partner' : undefined}
              ref={el => { if (el) seatEls.current.set(s, el); else seatEls.current.delete(s) }}
              // During the shuffle the next deal is already made underneath. Nobody is shown thinking, or holding
              // cards, until they are dealt out: a chip that lit up and went out again read as a flicker.
              active={!shuf && view.waitingFor.includes(s) && ACTIVE_PHASES.has(phase)} dealt={!shuf} lost={lostSeats[s]} bubble={bubbles[s]}>
              {lostSeats[s] && snap.isHost && (
                <button type="button" className="btn seat-sub-btn" onClick={() => session.substituteBot(s)}>Let the computer play</button>
              )}
            </SeatChip>
          ))}
        </div>
        {pairs && <SideScores view={view} sides={Array.from({ length: sideCount(view.config) }, (_, x) => x).filter(x => x !== sideOf(view.config, me))} />}
        {snap.mode === 'online' && !emoteBelow && emoteButton}
      </header>

      <div className="gs-board">
        <Board scores={view.scores} prevScores={view.prevScores} seats={view.seats} target={view.config.target} theme={settings.board} pairs={view.config.pairs} turned={wide} />
      </div>

      <div className="gs-mid" ref={midRef}>
        {midContent ?? <>
          <Table view={view} me={me} tw={tw} width={tableW}
            canCut={canCut} onCut={tapCut}
            canHeels={canHeels} onHeels={() => view.starter !== null && act({ type: 'claim', cards: [view.starter] })}
            setDeck={el => { deckEl.current = el }} setCrib={el => { cribEl.current = el }} prompt={msg?.text ?? prompt} />
          <div className="gs-hand" ref={setHand} aria-label="Your cards">
            <div className="gs-hand-cards" style={{ width: hw + hstep * Math.max(0, handCards.length - 1), height: hw * 1.4 }}>
              {handCards.map((c, i) => {
                const tappable = handTappable(c)
                const dim = pegAct !== null && !view.playable.includes(c)
                return (
                  <span key={c} className="hand-slot" data-hand-card={c} style={{ transform: `translateX(${i * hstep}px)` }}>
                    <PlayingCard card={c} width={hw} selected={sel.includes(c)} dim={dim}
                      onTap={tappable ? tapHand : undefined}
                      label={`${cardName(c)}${dim ? ', cannot play' : ''}`} />
                  </span>
                )
              })}
            </div>
          </div>
        </>}
      </div>

      <footer className="gs-bar">
        <div className={`me-chip${!multi && myTeamName(view, me) !== 'You' ? ' is-team' : ''}`} ref={el => { if (el) seatEls.current.set(me, el); else seatEls.current.delete(me) }} data-seat={me}>
          <span className="seat-av">
            <Faces seat={view.seats[me]} size={Math.round(36 * (wide ? 1.35 : 1))} ring={sideColour(view, me)} />
            {view.dealer === me && phase !== 'cutForDeal' && <span className="dealer-mark" aria-label="Dealer">D</span>}
          </span>
          <span className="me-info">
            <span className="me-name">{multi ? seatName(view, me) : myTeamName(view, me)}</span>
            <b className="me-score num" aria-label={`${view.scores[me]} points`}>{view.scores[me]}</b>
          </span>
          <Bubble b={bubbles[me]} place="above" profile={view.seats[me]} />
        </div>
        {snap.mode === 'online' && emoteBelow && emoteButton}
        <div className="bar-actions">{bar}</div>
      </footer>

      <div className="sr-only" aria-live="polite">{say}</div>
      <div className="sr-only" aria-live="assertive">{pegAct === 'go' || pegAct === 'last' ? prompt : ''}</div>
      <MenuSheet open={menu} onClose={() => setMenu(false)} config={view.config} onLeave={leave} />
      <EmoteSheet open={emotes} onClose={() => setEmotes(false)} onPick={e => session.emote(me, e)} profile={view.seats[me]} />
    </div>
  )
}

function failText(snap: SessionSnapshot) {
  switch (snap.error) {
    case 'no-host': return 'Nobody is hosting that room.'
    case 'blocked': return 'Your network blocked the connection. Try Wi-Fi.'
    case 'full': return 'That game is full.'
    case 'started': return 'That game has already started.'
    case 'version': return 'Your app and the host app are different versions. Reload to update.'
    case 'kicked': return 'The host removed you from the game.'
    case 'host-left': return 'The host left the game.'
    case 'offline': return 'You are offline.'
    default: return 'Something went wrong.'
  }
}
