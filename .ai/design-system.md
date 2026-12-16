# Design system

Guide: chess.com's structure (dark charcoal, big play-mode cards, solid green buttons that press down, bottom tabs, profile with trend lines). No chess.com artwork, logos or copied icons. Own identity: warm walnut board, felt green table, cream cards.

Tokens and shared classes live in `src/ui/tokens.css`. Use them; do not hard-code colours.

- Font: Nunito Variable, 600 body, 800 to 900 headings.
- Players: seat colours `--peg-0` red, `--peg-1` blue, `--peg-2` amber, always paired with the name or avatar.
- Touch targets at least 44px. Safe-area insets on top and bottom bars.
- Layout widths: 320 to 430px portrait first; centred max width 480px on larger screens.
- Motion: pegs walk hole by hole, cards slide and flip, 150 to 450ms. Respect reduced motion.
- Icons: simple inline SVG drawn for this app.
