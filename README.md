# BOOM OR BUST

Chain-explosion bank-or-push minigame for the **Cloud9 x JetBrains
Hackathon 2026, Category 3 (Event Mini Game)**. Second of three minigames
(CLUTCH! → BOOM OR BUST → DRAFT DUEL), all TypeScript + HTML5 canvas +
Vite, all art drawn in code, all sound via WebAudio synth.

## The game

60 seconds. Click an orb — it explodes, and nearby orbs chain into the
blast. The chain's points land in the POT. Then decide:

- **BANK** (SPACE or the BANK button) — the pot is yours, multiplier
  resets to ×1.
- **PUSH** — chain again within 4 seconds and the multiplier grows
  (×2, ×3, up to ×5).

If the push timer runs out, or you click a **DUD** (red, marked with an
X), the whole pot goes **BUST**. Golden orbs are worth 100, big orbs 25,
normal orbs 10. Top 5 scores of the day persist in localStorage.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5174
npm run test:smoke # Playwright headless Chromium
npm run build      # tsc strict + vite build
```

## Build status

Scaffold + compiling core written on the VM (7 Dec 2026). Junie on the
laptop (WebStorm/Air) finishes v1 from `.junie/plans/boom-or-bust-v1.md`:
juice polish, tuning from real playtests, verification. CLUTCH! (the
finished first game) is included in the same zip for reference.

## First prompt for Junie (paste in WebStorm AI Chat, Junie agent)

> Read `.junie/plans/boom-or-bust-v1.md` and `.junie/guidelines.md`, then
> finish v1 in Plan mode first: write your implementation plan, let me
> review it, then implement it in Code mode. After every change run
> `npm run build` and `npm run test:smoke`, and play-test the game in the
> browser before calling anything done. Focus on game feel (chain juice,
> push-timer tension, bust drama) and tuning the numbers from real play.
