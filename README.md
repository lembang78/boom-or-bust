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
- **PUSH** — chain again within 2.2 seconds and the multiplier grows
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


## Play it / watch it
- Live demo: https://lembang78.github.io/boom-or-bust/
- Demo video: https://youtu.be/Qrv203YRv-M
- Verified: `npm run build` clean, Playwright smoke test 27/27 passing, zero console errors.

## What's Next
- Booth mode: attract screen, one-button restart, and a daily Top 5 that resets for each event day.
- Touch controls so the game runs on a booth tablet, not just mouse/keyboard.
- A second difficulty tier for returning players who already topped the board.
