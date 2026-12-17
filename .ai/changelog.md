# Changelog

## 2026-12-17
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
