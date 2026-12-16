import { useEffect, useState } from 'react'
import { Sheet } from '../kit'
import { getActive, netDeps, setActive } from './active'
import { discardSaved, resumeSaved } from './deps'
import { deviceKV, readSaved } from '../../net/saved'
import { go } from './parts'
import { routeOfSaved, routeOfSession, sameRoom, startRisk, type StartRisk } from './startRisk'
import { toast } from './toast'

/** Opens the game or room this device is in, live or saved. False if there is nothing to continue. */
export function continueGame(): boolean {
  const a = getActive()
  if (a && a.getSnapshot().status !== 'failed') {
    go(routeOfSession(a.getSnapshot()))
    return true
  }
  return resumeFromSave()
}

function resumeFromSave(): boolean {
  const saved = readSaved(deviceKV)
  const s = saved && resumeSaved(netDeps())
  if (!saved || !s) return false
  setActive(s)
  go(routeOfSaved(saved))
  return true
}

interface Ask { risk: StartRisk; start: () => void }
let ask: ((a: Ask) => void) | null = null

/**
 * Every way of starting a game goes through here. If that would end a live or saved game (or room), the player is
 * asked first. Joining the room this device is already in continues it instead.
 */
export function guardStart(start: () => void, code?: string) {
  const snap = getActive()?.getSnapshot() ?? null
  const saved = readSaved(deviceKV)
  const same = code ? sameRoom(snap, saved, code) : null
  if (same === 'active' && snap) return go(routeOfSession(snap))
  if (same === 'saved' && resumeFromSave()) return
  const risk = startRisk(snap, saved)
  if (!risk || !ask) {
    start()
    return
  }
  ask({ risk, start })
}

function startAnyway(start: () => void) {
  if (getActive()) setActive(null)
  discardSaved()
  start()
}

export function StartGuard() {
  const [req, setReq] = useState<Ask | null>(null)
  useEffect(() => {
    ask = setReq
    return () => { ask = null }
  }, [])
  const r = req?.risk
  const keep = () => {
    setReq(null)
    if (!continueGame()) {
      discardSaved()
      toast('That game can no longer be continued')
    }
  }
  return (
    <Sheet open={!!req} onClose={() => setReq(null)} title="Start a new game?">
      {req && r && (
        <div className="stack">
          {r.stage === 'game' ? (
            <>
              <p>You have a game that is not finished. Starting a new one ends it.</p>
              <p className="dim small">{r.players.map((p, i) => `${p} ${r.scores[i] ?? 0}`).join(' · ')}</p>
            </>
          ) : (
            <>
              <p>{r.isHost ? 'You have a room open.' : 'You are in a room.'} Starting a new game {r.isHost ? 'closes' : 'leaves'} it.</p>
              <p className="dim small">Room {r.code} · {r.players.join(', ')}</p>
            </>
          )}
          {r.endsForOthers && <p><b>{r.stage === 'game' ? 'The game also ends for the other players.' : 'The room also closes for the other players.'}</b></p>}
          <button className="btn primary big wide" onClick={keep}>Continue that game</button>
          <button className="btn wide" onClick={() => { setReq(null); startAnyway(req.start) }}>Start anyway</button>
        </div>
      )}
    </Sheet>
  )
}
