# Changelog

## 2026-12-16
- First version: engine, computer players, daily hand, online play, friends, stats, game table and app screens.
- Security review fixes: host and seats tied to a verified device identity, one tab per game, lobby and finished game survive a host reload, stricter checks on messages, invitations from friends only.
- Fixed the game screen changing width on every frame, which made cards shake and taps miss.
- Browser tests that play complete games: online with 2 and 3 players, computer, same phone, daily.
- Optional Google sign-in (needs a client ID, see README).
- Done ignores taps for a moment after a new step appears, so a double tap cannot give up a hand.
