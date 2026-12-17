# Changelog

## 2026-12-17
- Just the board (`src/ui/scoreboard/`, route `#/board`): the pegging board on its own, for a game with real cards. 2 or 3 players, 121 or 61 holes, six boards, eight peg colours, names. Drag a peg (either one, along its own track) or tap a name and type points or the right total; the back peg then jumps past the front one. Undo, skunks, win. Rules in `model.ts`, kept on the phone under `cribbage.board.v1`, separate from the stats and not in backups.
- Three new boards for every mode: cherry, ocean, baked beans. Boards are now picked by picture (`board/BoardStyles.tsx`). An older version of the app cannot read a backup made with one of the new boards.
- Fixed: in pass and play, the two cards a player threw could keep flying, face up, over the "Pass to" screen for a moment. `e2e/local.spec.ts` now checks every frame for cards over that screen.
- Speed, on a simulated phone slowed 6 times with 400 saved games, before and after: first picture on slow 4G 3.2 to 0.8 s, opening again 1.2 to 0.27 s, work per tap in a game 443 to 167 ms, longest freeze when changing tab 625 to 153 ms. How: wood grain baked into pictures (`scripts/make-grain.mjs`) in place of live filters, holes drawn as one path, pegs moved by the graphics chip, glows faded rather than redrawn, online play (`net/room.ts`) and QR codes loaded on their own, throw analysis worked out in slices (`store/stats.ts`), other start-up work left for idle moments (`ui/idle.ts`). Not measured on a real phone.
- Reactions: the drawn people show the sender's own face for each of the eight reactions (`moodArt` in `kit/people.tsx`, `Avatar mood`). What phones send is unchanged, so old and new versions play together.
- Big moments (`game/Moments.tsx`): hands and cribs of 20 or more, a full-screen 29, beans raining on a phone that won, a skunk (two for a double) crossing the final board. Nothing blocks play except the versus screen and the 29, which a tap closes. Reduced motion shows the cards only.
- Voice lines (`game/voices.ts`, plain text to edit): banter for all 21 pairs before the first cut, plus lines for winning, being skunked and an opponent's big hand. Same on every phone in the game. Read aloud with voices on the device only, never ones that need a server. A phone reads the other players' lines, not its owner's. Follows the Sound setting.
- Make your avatar from a photo (`screens/AvatarMaker.tsx`): the photo is read on the device and turned into drawn parts, which can be changed by hand. Works with group photos (tap which face is yours). Made faces have all eight reactions. The avatar is a short code, `preset:me1-...` (`kit/look.ts`), drawn by every phone (`kit/made.tsx`). Older versions of the app show initials for it. Only add choices at the end of a list: saved codes hold positions.
- The photo reader (`ui/photo/`) uses MediaPipe, loaded only when first used (about 8 to 16 MB) and then kept. `@mediapipe/tasks-vision` is pinned to 0.10.35 on purpose: 1.4.0 sends usage data to Google. Check for outside addresses before moving to another version; `e2e/maker.spec.ts` fails if the app contacts one.
- Easter eggs: a hand worth nothing is "Nineteen!"; tapping your own name on Home seven times.
- Browser tests keep Vite's cache in the temp folder, because OneDrive can lock it inside the project.
- Privacy policy page (`public/privacy.html`), linked from the welcome and profile screens. Google requires one before sign-in can be opened to everyone. Update it whenever what the app stores or sends changes.
- Google sign-in switched on. Checked live: the button shows and Google's sign-in page opens for this site. Not yet tried: a completed sign-in, the iPhone home screen app, real phones.
- Google sign-in switched off again by removing the `GOOGLE_CLIENT_ID` repository variable. Without stats backup it added little. The code stays; privacy policy updated to match.
- Seven drawn faces added to the avatar picker, first in the grid (`src/ui/kit/people.tsx`). They share one head, so a new person is hair or hat, glasses, beard and top. Drawn from photos that are not in the project. New players and the second player on one phone never start with a face (`STARTER_AVATARS`).

## 2026-12-16
- First version: engine, computer players, daily hand, online play, friends, stats, game table and app screens.
- Security review fixes: host and seats tied to a verified device identity, one tab per game, lobby and finished game survive a host reload, stricter checks on messages, invitations from friends only.
- Fixed the game screen changing width on every frame, which made cards shake and taps miss.
- Browser tests that play complete games: online with 2 and 3 players, computer, same phone, daily.
- Optional Google sign-in (needs a client ID, see README).
- Done ignores taps for a moment after a new step appears, so a double tap cannot give up a hand.
- Saved games and recovery: one warning before any new game would end an unfinished or saved one (Start anyway, Continue that game); rejoining the same room continues it. Continue goes to the room for a saved lobby, and a reload on the room screen comes back to it. Discard on the Continue card; a guest save for a room that is gone is dropped after Back.
- Updates: the app checks for a new version when it becomes visible (at most every 15 minutes) and reloads into it only when no game is live and nothing is being typed; otherwise an "Update ready" notice. Never during a game.
- Daily streak counts a day only if played on its own date (`DailyResult.playedOn`). A daily play-out records won or lost even after a reload (game id `daily-<date>-...`).
- Storage: banner when this phone is not saving; at the record limit or when storage is full the oldest compacted games go; one damaged record, friend or daily entry is skipped on load; data that could not be read can be brought back from the Home screen.
- Error screen with Reload and Back to home. Room code read out by screen readers. Host Start is disabled while a guest reconnects. Muggins lost counts only this player's points (`DealRecord.mugginsFrom`).
- Published at https://asvale.github.io/cribbage/. Checked live: install files, offline start, full online games with 2 and 3 players. Not yet tried on real phones or with a real Google client ID.
