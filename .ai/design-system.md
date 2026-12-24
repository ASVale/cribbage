# Design system

Guide: chess.com's structure (dark charcoal, big play-mode cards, solid green buttons that press down, bottom tabs, profile with trend lines). No chess.com artwork, logos or copied icons. Own identity: warm walnut board, felt green table, cream cards.

Tokens and shared classes live in `src/ui/tokens.css`. Use them; do not hard-code colours.

- Font: Nunito Variable, 600 body, 800 to 900 headings.
- Players: one colour a side, `--peg-0` red, `--peg-1` blue, `--peg-2` amber, `--peg-3` violet, `--peg-4` cyan, `--peg-5` cream, always paired with the name or avatar. Partners share their side's colour and are also marked with the word Partner. Cream is light: use side colours as rings and dots, never as a background for text.
- Touch targets at least 44px. Safe-area insets on top and bottom bars.
- Layout widths: 320 to 430px portrait first; centred max width 480px on larger screens.
- A tablet on its side (landscape, at least 900 by 560: `ui/wide.ts`) fills the screen. Game: the board on end down the left, the table beside it, cards up to one and a half times the phone size. Menus: the tabs in a rail on the left, a page up to 720px, or two columns up to 1160px. Sheets are a centred panel. A phone on its side and a tablet held upright keep the phone layout.
- Motion: pegs walk hole by hole, cards slide and flip, 150 to 450ms. Respect reduced motion.
- Icons: simple inline SVG drawn for this app.
