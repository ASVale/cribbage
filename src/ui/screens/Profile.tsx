import { GUEST_ID } from '../../ai/family'
import { inSeason, useFestive } from '../festive'
import { lazy, Suspense, useRef, useState, type FormEvent } from 'react'
import type { Settings } from '../../store/types'
import { BoardStyles } from '../board/BoardStyles'
import { Avatar, Icon, Sheet } from '../kit'
import { BadgesLink } from './Badges'
import { CharacterPicker, OwnName } from './Character'
import { CardBackPicker, CutPicker, PegPicker, ShufflePicker } from './Looks'
import { dateKey, nameError, exportBackup, importBackup, saveProfile, updateSettings, useAppData } from './deps'
import { Page, Section, Segmented, Toggle, TopBar } from './parts'
import { copy, toast } from './toast'
import { isOwnPicture, type Who } from './who'

const DeckTry = lazy(() => import('./DeckTry').then(m => ({ default: m.DeckTry })))

export function Profile() {
  const data = useAppData()
  const profile = data.profile!
  const st = data.settings
  const festive = useFestive()
  const [editing, setEditing] = useState(false)
  const [restoring, setRestoring] = useState(false)

  const download = () => {
    const blob = new Blob([exportBackup()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `cribbage-backup-${dateKey(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <Page className="is-two">
      <TopBar title="Profile" />
      {/* On a wide screen everything runs down one column and on down a second. */}
      <div className="flow">
      <div className="profile-head">
        <Avatar profile={profile} size={72} ring="var(--green)" />
        <div className="grow" style={{ minWidth: 0 }}>
          <h2 style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{profile.name}</h2>
          <p className="dim small">{data.records.length} games · {data.friends.length} friends</p>
          {data.google && <p className="dim small">Signed in with Google</p>}
        </div>
        <button className="btn" onClick={() => setEditing(true)}><Icon name="edit" size={18} />Edit</button>
      </div>

      <div className="list"><BadgesLink /></div>

      <Section title="Play">
        <div className="list">
          <Toggle icon="sound" label="Sound" checked={st.sound} onChange={sound => updateSettings({ sound })} />
          <Toggle icon="vibrate" label="Vibration" hint="Where the phone supports it" checked={st.haptics} onChange={haptics => updateSettings({ haptics })} />
          <Toggle icon="cards" label="Four-colour cards" hint="Clubs green, diamonds blue" checked={st.fourColour} onChange={fourColour => updateSettings({ fourColour })} />
          <Toggle icon="profile" label="Family face cards" hint="The family as the jacks, queens and kings" checked={st.familyDeck} onChange={familyDeck => updateSettings({ familyDeck })} />
          <Toggle icon="cards" label="Shake to shuffle" hint="Shake the phone, or tap the deck, before a cut and before you deal" checked={st.shuffle} onChange={shuffle => updateSettings({ shuffle })} />
          {inSeason() && <Toggle icon="palette" label="Christmas" hint="Snow, hats, crackers and Christmas games, until 5 January" checked={st.festive} onChange={festive => updateSettings({ festive })} />}
          {data.family.beaten[GUEST_ID] !== undefined && <Toggle icon="profile" label="Wear your Santa hat" hint="Won from Father Christmas. Shows on this phone." checked={st.hat} onChange={hat => updateSettings({ hat })} />}
          {data.skunks.beaten !== null && <Toggle icon="profile" label="Wear your boater" hint="Won from Cam and Bert. Shows on this phone." checked={st.boater} onChange={boater => updateSettings({ boater })} />}
        </div>
        <div className="panel stack">
          <Segmented label="Animation speed" value={st.speed} onChange={speed => updateSettings({ speed })}
            options={[{ value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }]} />
          <Segmented label="Dealer's extra hand" value={st.cribName} onChange={cribName => updateSettings({ cribName })}
            options={[{ value: 'crib', label: 'Crib' }, { value: 'box', label: 'Box' }]} />
          <p className="dim small">What this phone calls it. Some call the crib the box.</p>
          <BoardStyles value={st.board} onChange={board => updateSettings({ board })} />
          <CardBackPicker value={st.cardBack} badges={data.badges} onChange={cardBack => updateSettings({ cardBack })} />
          <PegPicker value={st.peg} badges={data.badges} onChange={peg => updateSettings({ peg })} />
          <ShufflePicker value={st.shuffleStyle} badges={data.badges} onChange={shuffleStyle => updateSettings({ shuffleStyle })} />
          <CutPicker value={st.cutStyle} badges={data.badges} onChange={cutStyle => updateSettings({ cutStyle })} />
          <Suspense fallback={null}><DeckTry /></Suspense>
          <p className="dim small">Locked looks are won by earning badges. Your pegs and cut show on this phone. Online, the others see your shuffle when you deal.</p>
          {festive && <p className="dim small">While Christmas is on, games use the Christmas board, cards and pegs. Your own choices come back on 6 January, or when you switch Christmas off.</p>}
        </div>
      </Section>

      <Section title="Help">
        <div className="list">
          <a className="list-row" href="#/rules"><span className="row-icon"><Icon name="help" /></span><span className="grow row-title">How to play</span><Icon name="forward" size={18} /></a>
          <a className="list-row" href="#/install"><span className="row-icon"><Icon name="install" /></span><span className="grow row-title">Add to home screen</span><Icon name="forward" size={18} /></a>
          <a className="list-row" href="./privacy.html"><span className="row-icon"><Icon name="lock" /></span><span className="grow row-title">Privacy policy</span><Icon name="forward" size={18} /></a>
        </div>
      </Section>

      <Section title="Your data">
        <p className="dim small" style={{ marginTop: -4 }}>Everything is kept on this phone only{data.google ? ', even when signed in with Google' : ''}. Save a backup before you change phones or clear the browser.</p>
        <div className="list">
          <button className="list-row" onClick={download}><span className="row-icon"><Icon name="download" /></span>
            <span className="grow"><span className="row-title">Save a backup</span><span className="row-sub">Downloads a small file</span></span></button>
          <button className="list-row" onClick={() => copy(exportBackup())}><span className="row-icon"><Icon name="copy" /></span>
            <span className="grow"><span className="row-title">Copy backup as text</span><span className="row-sub">Paste it into a note or message to yourself</span></span></button>
          <button className="list-row" onClick={() => setRestoring(true)}><span className="row-icon"><Icon name="upload" /></span>
            <span className="grow"><span className="row-title">Restore a backup</span><span className="row-sub">Replaces what is on this phone</span></span></button>
        </div>
      </Section>

      <details className="panel">
        <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontWeight: 800 }}>Advanced: relay server</summary>
        <RelayFields turn={st.turn} />
      </details>
      </div>

      {editing && <WhoSheet open onClose={() => setEditing(false)} />}
      <RestoreSheet open={restoring} onClose={() => setRestoring(false)} />
    </Page>
  )
}

function RelayFields({ turn }: { turn: Settings['turn'] }) {
  const [url, setUrl] = useState(turn?.url ?? '')
  const [username, setUsername] = useState(turn?.username ?? '')
  const [credential, setCredential] = useState(turn?.credential ?? '')
  const [error, setError] = useState('')
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!url.trim()) { updateSettings({ turn: null }); toast('Relay removed'); return }
    if (!/^turns?:/i.test(url.trim())) { setError('The address starts with turn: or turns:'); return }
    setError('')
    updateSettings({ turn: { url: url.trim(), username: username.trim(), credential } })
    toast('Relay saved')
  }
  return (
    <form className="stack" onSubmit={save} style={{ paddingTop: 'var(--s3)' }}>
      <p className="dim small">Relay server (TURN): only needed if phones cannot connect on your networks. Leave empty otherwise.</p>
      <label><span className="field-label">Address</span>
        <input className="field" value={url} onChange={e => setUrl(e.target.value)} placeholder="turn:relay.example.com:3478" autoCapitalize="off" spellCheck={false} /></label>
      <label><span className="field-label">Username</span>
        <input className="field" value={username} onChange={e => setUsername(e.target.value)} autoCapitalize="off" autoComplete="off" spellCheck={false} /></label>
      <label><span className="field-label">Password</span>
        <input className="field" type="password" value={credential} onChange={e => setCredential(e.target.value)} autoComplete="off" /></label>
      {error && <p className="field-error">{error}</p>}
      <button className="btn wide" type="submit">Save relay</button>
    </form>
  )
}

function WhoSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { name, avatar } = useAppData().profile!
  const [who, setWho] = useState<Who>({ name, avatar })
  const err = nameError(who.name)
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (err) return
    saveProfile({ name: who.name.trim(), avatar: who.avatar })
    toast(isOwnPicture(who.avatar) ? 'Profile saved' : `You are ${who.name}`)
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Who are you?">
      <form className="stack" onSubmit={save}>
        <CharacterPicker value={who} onChange={setWho} legend="Pick somebody, and take their name" />
        <OwnName value={who} onChange={setWho} tried />
        <button className="btn primary wide" type="submit" disabled={!!err}>Save</button>
      </form>
    </Sheet>
  )
}

function RestoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const restore = (t: string) => {
    const res = importBackup(t)
    if (!res.ok) { setError(res.error); return }
    setText(''); setError(''); toast('Backup restored'); onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Restore a backup">
      <div className="stack">
        <div className="note"><Icon name="info" size={20} /><span>This replaces your profile, friends, games and settings on this phone.</span></div>
        <button className="btn wide" onClick={() => file.current?.click()}><Icon name="upload" size={20} />Choose backup file</button>
        <input ref={file} type="file" accept="application/json,.json,.txt" hidden
          onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) restore(await f.text()) }} />
        <label><span className="field-label">Or paste the backup text</span>
          <textarea className="field" value={text} onChange={e => { setText(e.target.value); setError('') }} spellCheck={false} /></label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn primary wide" disabled={!text.trim()} onClick={() => restore(text)}>Restore</button>
      </div>
    </Sheet>
  )
}
