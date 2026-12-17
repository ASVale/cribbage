/** How often a visible page asks for a new version, at most. */
export const CHECK_EVERY_MS = 15 * 60_000

/**
 * A waiting new version may reload the page only when nothing would be lost: no live game or room, not on the
 * game, room or board-only screen, nothing being typed and no dialog open.
 */
export function safeToReload(o: { route: string; live: boolean; typing: boolean; dialog: boolean }): boolean {
  return !o.live && !o.typing && !o.dialog && o.route !== 'game' && o.route !== 'lobby' && o.route !== 'board'
}

/** Whether a visible page should ask for a new version now. */
export const dueForCheck = (lastCheck: number, now: number) => now - lastCheck >= CHECK_EVERY_MS
