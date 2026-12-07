# BOOM OR BUST — project guidelines (applied to every Junie prompt)

## Project
- TypeScript + HTML5 canvas game, Vite. Web game for the Cloud9 x JetBrains
  hackathon, Category 3 (Event Mini Game). Solo build, 3-week window.
- All art drawn in code (canvas/CSS). All sound via WebAudio synth.
  No paid assets, no external fonts, no audio files.
- Original names and art only. No Riot IP, no Cloud9 logos, nothing copied.
- Sister project CLUTCH! lives in `../clutch/` — same stack, same Top-5
  feature, same file layout. Copy its patterns; do not copy its game.

## Code rules
- TypeScript strict (`noUnusedLocals`, `noUnusedParameters`). `npm run build`
  must pass with zero errors.
- Keep modules small and single-purpose: `game.ts` (loop/state), `audio.ts`
  (synth), `storage.ts` (Top 5), `types.ts` (shared types), `main.ts` (boot).
- No dependencies beyond Vite + TypeScript for the game itself.
- Every gameplay number (timers, values, chain radius, multiplier) lives in
  one constants block at the top of `game.ts` — never magic numbers
  scattered through the code.
- Expose a minimal test hook `window.__boom` (state + spawn helpers) for
  the Playwright smoke test. Mark it clearly as test-only.

## Game feel (non-negotiable)
- Juice on every meaningful event: particles on chains, screen shake scaled
  to chain size, slow-mo on bust, synth sound on pop/chain/bank/bust.
- The gamble must always be visible: the pot, the multiplier, and the push
  timer are on screen whenever a pot is at risk.
- Never silently punish the player: dud orbs are visibly marked (red + X),
  the push timer is always shown while it runs.

## Verification
- After any change: `npm run build`, then `npm run test:smoke`.
- Run the game and play-test it (Playwright) before calling anything done.
  Do not trust "tests pass" alone for game feel — check behaviour on screen.
