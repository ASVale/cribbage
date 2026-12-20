import type { IconName } from '../kit'

/** The tabs along the bottom. */
export const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '', label: 'Home', icon: 'home' },
  { path: 'daily', label: 'Daily', icon: 'daily' },
  { path: 'friends', label: 'Friends', icon: 'friends' },
  { path: 'stats', label: 'Stats', icon: 'stats' },
  { path: 'profile', label: 'Profile', icon: 'profile' },
]

/** The ways to play, as the home screen names them. */
export const ONLINE = { title: 'Play online', text: 'Friends on their own phones, by code or link.' }
export const LOCAL = { title: 'Same phone', text: 'Pass this phone around the table.' }
export const COMPUTER = { title: 'Play the computer', text: 'Three levels, from gentle to sharp.' }
export const BOARD = { title: 'Just the board', text: 'Playing with real cards? Peg the score here.' }
/** All of them in one list, for the home screen of somebody who can use none of them. */
export const WAYS = [ONLINE, LOCAL, COMPUTER, { title: 'Play the family', text: 'Each is harder than the last.' }, { title: "Today's hand", text: 'Six cards. What would you throw?' }, BOARD]
