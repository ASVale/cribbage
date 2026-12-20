import { useRef, useState } from 'react'
import { play } from '../feedback'
import { Avatar } from '../kit'
import { skunk } from '../kit/skunks'
import { useAppData } from '../screens/deps'
import { TABS, WAYS } from '../screens/places'
import { toast } from '../screens/toast'
import { awning, BURST, CLOUD, FLY, skunkButton, skunkTab, type Look } from './art'
import { REFUSALS } from './script'
import './skunk.css'

const art = (html: string) => ({ dangerouslySetInnerHTML: { __html: html } })
const LOOKS: Look[] = [['smug', 'smirk'], ['happy', 'open'], ['dizzy', 'tongue'], ['sleepy', 'smile'], ['wide', 'open'], ['smug', 'tongue']]
const BUTTONS = WAYS.map((p, i) => ({ ...p, html: skunkButton(LOOKS[i % LOOKS.length], i) }))
const TAB_FACES = TABS.map((t, i) => ({ ...t, html: skunkTab(LOOKS[(i + 1) % LOOKS.length], i) }))
const AWNING = awning(304, 9, 24)
const PEEK = { cam: skunk('cam', 'rest', false), bert: skunk('bert', 'rest', false) }

let turn = 0
/** What somebody is told when they try anything but Play. A different line each time. */
export const refuse = (name: string) => {
  toast(REFUSALS[turn++ % REFUSALS.length].replace('{x}', name))
  play('skunk')
}

/** The home screen while its owner is locked in: every button but one has gone off. */
export function Stunk({ onPlay }: { onPlay: () => void }) {
  const profile = useAppData().profile!
  // The button that was just tried shakes. Two names for one movement, so trying the same one again starts it afresh.
  const [shook, setShook] = useState<[string, number]>(['', 0])
  const n = useRef(0)
  const no = (name: string) => { setShook([name, ++n.current]); refuse(name) }
  const moving = (name: string) => (shook[0] === name ? (shook[1] % 2 ? ' is-no-a' : ' is-no-b') : '')
  return (
    <div className="stunk">
      <main className="stunk-page">
        {['12%', '40%', '70%'].map((top, i) => <span key={top} className="stunk-fog" style={{ top, animationDelay: `${i * -3.5}s` }} aria-hidden />)}
        <header className="stunk-hello">
          <Avatar profile={profile} size={64} ring="#8fbf35" mood="ouch" />
          <div className="grow"><p className="small">It stinks in here</p><h1>{profile.name}</h1></div>
        </header>
        <div className="stunk-shop">
          <span className="stunk-glow" aria-hidden />
          <svg className="stunk-peek is-cam" viewBox="-18 -22 36 26" aria-hidden {...art(PEEK.cam)} />
          <svg className="stunk-peek is-bert" viewBox="-18 -22 36 26" aria-hidden {...art(PEEK.bert)} />
          <button type="button" className="stunk-play" onClick={() => { play('tap'); onPlay() }}>
            <svg className="stunk-awning" viewBox="0 0 304 46" aria-hidden {...art(AWNING)} />
            <span className="stunk-tri" aria-hidden><svg viewBox="0 0 24 24"><path d="M6 3.5L20.5 12L6 20.5Z" fill="#fff" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /></svg></span>
            <b>Play</b>
          </button>
        </div>
        <div className="stunk-list">
          {BUTTONS.map((b, i) => (
            <button key={b.title} type="button" className={`stunk-card${moving(b.title)}`} onClick={() => no(b.title)}>
              <svg className="stunk-art" viewBox="0 0 304 134" aria-hidden {...art(b.html)} />
              <span className="stunk-label"><b>{b.title}</b><span>{b.text}</span></span>
              <svg className="stunk-puff" viewBox="0 0 88 48" style={{ animationDelay: `${-i * 1.3}s` }} aria-hidden {...art(CLOUD)} />
              <svg className="stunk-burst" viewBox="0 0 88 48" aria-hidden {...art(BURST)} />
              <svg className="stunk-fly" viewBox="-8 -6 16 13" style={{ animationDelay: `${-i * .7}s`, left: `${30 + (i * 23) % 50}%` }} aria-hidden {...art(FLY)} />
            </button>
          ))}
        </div>
      </main>
      <nav className="stunk-tabs" aria-label="Main">
        {TAB_FACES.map(t => (
          <button key={t.label} type="button" className={moving(t.label).trim() || undefined} onClick={() => no(t.label)}>
            <svg viewBox="-24 -38 48 54" aria-hidden {...art(t.html)} />{t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** The skunks leaving, over the real home screen, once somebody is let out. */
export function Escape() {
  return (
    <div className="stunk-escape" aria-hidden>
      {BUTTONS.slice(0, 5).map((b, i) => <svg key={b.title} viewBox="0 0 304 134" style={{ top: `${14 + i * 15}%`, animationDelay: `${350 + i * 200}ms` }} {...art(b.html)} />)}
    </div>
  )
}
