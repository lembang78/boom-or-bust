// BOOM OR BUST — boot + DOM wiring (menu, HUD, end screen, Top 5).
// The playfield itself is canvas; menus and HUD are DOM for crisp text
// and easy testability.

import { Game } from './game';
import type { EndScreen, HudRefs } from './game';
import type { ScoreBreakdown, ScoreEntry } from './types';
import { loadTop5 } from './storage';
import './style.css';

const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el;
};

const canvas = $('game') as HTMLCanvasElement;
const hudEl = $('hud');
const menuEl = $('menu');
const endEl = $('end');

function renderTop5(el: HTMLElement, list: ScoreEntry[], highlightScore?: number): void {
  if (list.length === 0) {
    el.innerHTML = '<h3>TOP 5 TODAY</h3><p>No scores yet today — be the first.</p>';
    return;
  }
  el.innerHTML = '<h3>TOP 5 TODAY</h3>' + list
    .map((e, i) => `<div class="row${highlightScore === e.score ? ' me' : ''}"><span>${i + 1}. ${e.name}</span><span>${e.score}${e.win ? ' ★' : ''}</span></div>`)
    .join('');
}

const endScreen: EndScreen = {
  show(bd: ScoreBreakdown, top5: ScoreEntry[], canSave: boolean): void {
    hudEl.classList.add('hidden');
    endEl.classList.remove('hidden');
    $('end-title').textContent = bd.win ? 'BANKED BIG!' : 'TIME UP!';
    $('end-title').classList.toggle('lose', !bd.win);
    $('end-reason').textContent = bd.reason;
    $('end-breakdown').innerHTML =
      `Banked: <b>${bd.banked}</b> &nbsp;·&nbsp; Best chain: <b>${bd.bestChain}</b> &nbsp;·&nbsp; Chains: <b>${bd.chains}</b> &nbsp;·&nbsp; Busts: <b>${bd.busts}</b><br>` +
      `TOTAL: <b>${bd.total}</b>`;
    const row = $('initials-row');
    row.classList.toggle('hidden', !canSave);
    renderTop5($('end-top5'), top5);
    (window as unknown as { __boomScore?: number }).__boomScore = bd.total;
  },
};

const hud: HudRefs = {
  timer: $('timer'),
  score: $('score'),
  pot: $('pot'),
  mult: $('mult'),
  pushWrap: $('push-wrap'),
  pushFill: $('push-fill'),
  pushNum: $('push-num'),
  bankBtn: $('bank-btn'),
};

const game = new Game(canvas, hud, endScreen);

canvas.addEventListener('click', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((ev.clientX - rect.left) / rect.width) * 960;
  const y = ((ev.clientY - rect.top) / rect.height) * 540;
  game.click(x, y);
});

$('start-btn').addEventListener('click', () => {
  menuEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  game.start();
});

$('restart-btn').addEventListener('click', () => {
  endEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  game.start();
});

$('save-score-btn').addEventListener('click', () => {
  const input = $('initials') as HTMLInputElement;
  const list = game.saveScore(input.value.trim() || 'ACE');
  $('initials-row').classList.add('hidden');
  renderTop5($('end-top5'), list, (window as unknown as { __boomScore?: number }).__boomScore);
});

$('bank-btn').addEventListener('click', () => game.bank());

window.addEventListener('keydown', (ev) => {
  if (ev.code === 'Space' && !hudEl.classList.contains('hidden')) {
    ev.preventDefault();
    game.bank();
  }
});

// Menu shows today's Top 5 on load.
renderTop5($('menu-top5'), loadTop5());

// Test-only hook for the Playwright smoke test.
(window as unknown as { __boom: unknown }).__boom = {
  state: () => game.debugState(),
  spawn: (kind: 'normal' | 'big' | 'golden' | 'dud', x?: number, y?: number) => game.debugSpawn(kind, x, y),
  click: (x: number, y: number) => game.debugClick(x, y),
  bank: () => game.debugBank(),
  clear: () => game.debugClear(),
  setTimeLeft: (s: number) => game.debugSetTimeLeft(s),
  setPushTimer: (s: number) => game.debugSetPushTimer(s),
  breakdown: () => game.debugBreakdown(),
  start: () => {
    menuEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    game.start();
  },
};
