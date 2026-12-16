# Module interfaces

Each area has one owner. Only edit files in your own area. These signatures are fixed; if one cannot work, say so in your report instead of changing it silently.

## src/engine (owner: engine)
`types.ts` and `score.ts` exist. Add `game.ts`, `rng.ts`:
```ts
createGame(config: GameConfig, seats: SeatInfo[], seed: number, opts?: { id?: string; now?: number }): GameState   // phase cutForDeal
createPosition(p: { config: GameConfig; seats: SeatInfo[]; seed: number; dealer: number; scores: number[]; seat0Cards: Card[]; id?: string; now?: number }): GameState // phase discard, seat 0 holds exactly these cards
reduce(state: GameState, seat: number, action: Action): ReduceResult      // pure, never mutates, never throws on bad input
viewFor(state: GameState, seat: number): GameView
waitingFor(state: GameState): number[]
toRecord(state: GameState, mode: GameMode, mySeat: number, endedAt: number): GameRecord
skunkLevel(score: number, target: 121 | 61): 0 | 1 | 2
```

## src/ai (owner: ai)
```ts
// discard.ts
interface ThrowEval { thrown: Card[]; kept: Card[]; handAvg: number; handMin: number; handMax: number; cribAvg: number; total: number } // cribAvg is the crib's value to whoever owns it (positive); total = handAvg + cribAvg if dealer, minus if not
rankThrows(dealt: Card[], isDealer: boolean, players: 2 | 3): ThrowEval[]   // best first. 6 cards -> 15 throws, 5 cards -> 5 throws. Under 30 ms on a phone
throwLoss(deal: DealRecord, seat: number, players: 2 | 3): number           // 0 = best throw
// bot.ts
chooseAction(view: GameView, level: BotLevel, random?: () => number): Action | null  // null if not waiting for this seat. Uses only what the view shows
```

## src/daily (owner: ai)
```ts
interface DailyHand { date: string; cards: Card[]; isDealer: boolean; scores: [number, number] } // scores: [me, opponent]
dailyHand(date: string): DailyHand          // same on every phone
dateKey(d: Date): string                    // local 'YYYY-MM-DD'
FIRST_DAY: string                           // archive start
```

## src/net (owner: net)
```ts
// session.ts
interface NetDeps { profile: PlayerProfile; turn: Settings['turn']; dailyPicks: () => DailyPicks; onPeer: (p: PlayerProfile, daily: DailyPicks) => void; onRecord: (r: GameRecord) => void }
createLocalSession(o: { mode: 'local' | 'bot' | 'daily'; config: GameConfig; seats: SeatInfo[]; mySeats: number[]; position?: { dealer: number; scores: number[]; seat0Cards: Card[] }; onRecord: (r: GameRecord) => void; id?: string }): GameSession  // daily play-outs use id 'daily-<date>-...'
hostSession(deps: NetDeps, config: GameConfig): GameSession
joinSession(deps: NetDeps, code: string): GameSession
savedGame(): { kind: 'host' | 'guest' | 'local'; code?: string; players: string[]; scores: number[]; at: number; stage: 'lobby' | 'game' | 'over' } | null   // unfinished game on this device
resumeSaved(deps: NetDeps): GameSession | null
discardSaved(): void
joinUrl(code: string): string; codeFromUrl(url: string): string | null; normalizeCode(text: string): string | null
// invites.ts
openInbox(profile: PlayerProfile, turn: Settings['turn'], onInvite: (i: { from: PlayerProfile; code: string; players: 2 | 3; target: 121 | 61; reply: (accepted: boolean) => void }) => void): () => void
sendInvite(deps: NetDeps, friendId: string, code: string, config: GameConfig, timeoutMs?: number): Promise<'accepted' | 'declined' | 'no-answer'>
```
onRecord fires once per finished game per device, with mySeat = the device owner's seat (mySeats[0]).

## src/store (owner: store)
```ts
// store.ts
getData(): AppData; subscribe(fn): () => void; useAppData(): AppData
saveProfile(p: { name: string; avatar: string }): PlayerProfile     // creates the id the first time
updateSettings(patch: Partial<Settings>): void
addFriend(p: PlayerProfile): void; removeFriend(id: string): void; updatePeer(p: PlayerProfile, daily: DailyPicks): void  // refreshes an existing friend only
addRecord(r: GameRecord): void                                       // ignores duplicate ids
saveDaily(r: DailyResult): void                                     // playedOn defaults to today
corruptText(): string | null; recoverCorrupt(): { ok: true; added: number } | { ok: false }; dropCorrupt(): void  // data that could not be read at start
isStored(): boolean                                                  // false: nothing is being saved on this phone
exportBackup(): string; importBackup(text: string): { ok: true } | { ok: false; error: string }
friendCode(p: PlayerProfile): string; parseFriendCode(text: string): PlayerProfile | null; friendUrl(p): string; friendFromUrl(url): PlayerProfile | null  // avatar photos are left out of codes
// stats.ts
computeStats(records: GameRecord[], filter: StatsFilter): Stats
dailySummary(daily: Record<string, DailyResult>, today: string): { played: number; streak: number; bestStreak: number; bestThrows: number; avgLoss: number | null }
```

## src/ui
Owner table: `src/ui/cards/*`, `src/ui/board/*`, `src/ui/game/*`, `src/ui/feedback.ts`
```tsx
<PlayingCard card={Card | null /* null = back */} width={number} selected? dim? badge?: string onTap?={() => void} label?: string />
<Board scores={number[]} prevScores={number[]} seats={SeatInfo[]} target={121 | 61} theme={Settings['board']} />
<GameScreen session={GameSession} onExit={() => void} onAddFriend?={(p: PlayerProfile) => void} />   // whole screen from cut for deal to result and review. Does not handle the lobby
play(sound: 'card' | 'peg' | 'score' | 'bad' | 'win' | 'lose' | 'tap' | 'turn'): void; buzz(kind: 'light' | 'heavy'): void   // feedback.ts, reads settings
```
Owner shell: `src/main.tsx`, `src/ui/App.tsx`, `src/ui/kit/*`, `src/ui/screens/*`, `public/*`
```tsx
<Avatar profile={{ name: string; avatar: string }} size={number} ring?: string />
<Icon name={...} size? />  <Sheet open onClose title>…</Sheet>   // bottom sheet
PRESET_AVATARS: { id: string; label: string }[]
```
