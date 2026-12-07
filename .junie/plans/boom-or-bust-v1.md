# BOOM OR BUST v1 — implementation plan

> Plan-mode artifact (Junie playbook: Ask → Plan → Code → verify).
> Status: scaffold written on the VM 7 Dec 2026 (compiling core: orbs,
> chains, pot/bank/bust, timer, Top 5, smoke test). Junie on Roby's laptop
> (WebStorm/Air) finishes v1 from this plan: juice polish, tuning from
> real playtests, verification.
> NOTE: Junie CLI is installed on the VM (v1468.30) and authenticated, but
> the VM's egress proxy blocks its LLM calls (its HTTP client ignores proxy
> settings). That is why v1 is finished in WebStorm on the laptop, where
> Junie runs on the laptop's own network.

## Goal
Playable v1 of BOOM OR BUST: a 60-second chain-explosion gambling
minigame in the browser — click orbs, chain the blast, then bank the pot
or push your luck. Must be more interesting than a plain clicker: the
bank-or-push decision every few seconds, dud orbs, a ticking push window,
a growing multiplier, golden orbs.

## Stack
TypeScript + HTML5 canvas, Vite. No game dependencies. WebAudio synth for
sound. localStorage for Top 5. Playwright (headless Chromium) smoke test.

## Files
- `package.json`, `tsconfig.json` (strict), `vite.config.ts` (port 5174)
- `index.html` — canvas + DOM HUD + menu/end overlays
- `src/style.css` — dark arena styling, overlays, HUD
- `src/types.ts` — `OrbKind`, `Orb`, `ScoreEntry`, `ScoreBreakdown`
- `src/audio.ts` — `Sfx` class: tone/noise synth helpers + named effects
- `src/storage.ts` — Top 5 of the day in localStorage (`boom.top5.<date>`)
- `src/game.ts` — `Game` class: loop, spawning, input, chains, pot/bank/
  bust, scoring, particles, shake, slow-mo, rendering
- `src/main.ts` — boot, DOM wiring, `window.__boom` test hook
- `tests/smoke.mjs` — Playwright smoke test (no console errors, click,
  chain, bank, dud bust, golden orb, full round, Top 5 persistence)
- `.junie/guidelines.md`, `.junie/plans/boom-or-bust-v1.md` (this file)
- `.idea/` — WebStorm project files + `npm run dev` run configuration

## Game design (v1)
- Canvas 960×540. Orbs drift slowly and bounce off the walls. Click an
  orb to explode it; every orb within the chain radius (90px + target
  radius) of any exploding orb joins the chain.
- Round: 60 s. When the timer hits 0, whatever is left in the pot
  auto-banks and the round ends.
- Orb values: normal 10 (cyan, r16), big 25 (orange, r22), golden 100
  (gold, r18, pulses), dud 0 (dark red + white X, r15).
- Spawning: ~12 orbs on the field, one new orb every 0.9 s. Golden orb
  every 12 s. Duds appear only after 15 s, chance growing 8% → 22%.
- After every chain, the chain's points (sum of orb values × current
  multiplier) land in the POT and a 4 s PUSH window starts. The player
  must either BANK (SPACE or BANK button — pot moves to the banked total,
  multiplier resets to ×1) or PUSH by chaining again inside the window
  (multiplier +1, up to ×5, window restarts).
- If the push window runs out, or the player clicks a DUD, the whole pot
  goes BUST (lost, multiplier resets, slow-mo + shake + bust sound).
- Clicking empty space does nothing. The round-end auto-bank means a pot
  held at the buzzer is safe.
- Score: banked total. "Win" = banked ≥ 500 (tunable — see WIN_SCORE).
  Best chain (single biggest chain payout) and bust count are shown on
  the end screen.
- Top 5 of the day: on round end, if the score qualifies, ask for
  3-letter initials and save; list shown on menu and end screens;
  persists across reload.
- Juice: explosion particles per orb, screen shake scaled to chain size,
  slow-mo (0.3× for ~0.8 s) on bust, WebAudio synth for pop/chain/bank/
  bust/golden/tick/win/lose. Push timer bar drains in the HUD; multiplier
  is always visible next to the pot.

## Verification (acceptance)
1. `npm run dev` serves the game on port 5174; loads with zero console
   errors.
2. Playwright smoke test passes: load, click orb (pot 10), bank (banked
   10), 3-orb chain (pot 30, mult ×2), dud busts pot (busts 1), golden
   orb (pot 100), full 60 s round ends with score computed, Top 5
   persists across reload.
3. Each rule verified via the `__boom` hook: chain flood-fill, bank
   resets the multiplier, push-window expiry busts, dud click busts,
   round-end auto-bank.
4. Files + exact run/play commands listed in the final report.

## Out of scope for v1 (later phases)
Demo video, GitHub repo, Devpost submission, difficulty tuning from real
playtests (orb speed, spawn rate, dud chance, push window length),
mobile/touch controls, extra modes.
