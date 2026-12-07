// BOOM OR BUST — core game: loop, orbs, chains, pot/bank/bust, scoring.
//
// The loop: click an orb -> it explodes and chains to nearby orbs -> the
// chain's points land in the POT. BANK (SPACE / button) secures the pot.
// PUSH by chaining again within the push window and the multiplier grows.
// If the window runs out, or you click a DUD, the whole pot goes BUST.

import { Sfx } from './audio';
import { loadTop5, qualifies, saveScore as storeScore } from './storage';
import type { Orb, OrbKind, ScoreBreakdown, ScoreEntry } from './types';

export interface HudRefs {
  timer: HTMLElement;
  score: HTMLElement;
  pot: HTMLElement;
  mult: HTMLElement;
  pushWrap: HTMLElement;
  pushFill: HTMLElement;
  pushNum: HTMLElement;
  bankBtn: HTMLElement;
}

export interface EndScreen {
  show(bd: ScoreBreakdown, top5: ScoreEntry[], canSave: boolean): void;
}

// ---- All gameplay numbers live here. Tune these, nowhere else. ----
const W = 960;
const H = 540;
const ROUND_SECONDS = 60;
const ORB_TARGET = 12;
const SPAWN_INTERVAL = 0.78;
const ORB_SPEED_MIN = 28;
const ORB_SPEED_MAX = 48;
const GOLDEN_EVERY = 12;
const DUD_START = 12;
const DUD_BASE_CHANCE = 0.08;
const DUD_RAMP_PER_SECOND = 0.005;
const DUD_MAX_CHANCE = 0.28;
const BIG_ORB_CHANCE = 0.18;
const CHAIN_RADIUS = 76;
const PUSH_WINDOW = 2.2;
const MULT_MAX = 5;
const MULT_CHAIN_STEP = 3;
const WIN_SCORE = 500;
const PUSH_URGENCY_START = 1.6;
const PUSH_CRITICAL = 0.8;
const PUSH_TICK_INTERVAL = 0.65;
const PUSH_TICK_CRITICAL_INTERVAL = 0.3;
const CHAIN_SHAKE_BASE = 3;
const CHAIN_SHAKE_PER_ORB = 1.25;
const CHAIN_SHAKE_MAX = 18;
const CHAIN_EFFECT_ORB_CAP = 12;
const CHAIN_PARTICLE_BASE = 6;
const CHAIN_PARTICLE_PER_ORB = 1.5;
const CHAIN_PARTICLE_MAX = 18;
const CHAIN_FLOAT_BASE = 22;
const CHAIN_FLOAT_PER_ORB = 1.5;
const CHAIN_FLOAT_MAX = 40;
const GOLDEN_PARTICLE_COUNT = 16;
const BANK_FLOAT_SIZE = 24;
const BUST_IMPACT_POT_CAP = 5000;
const BUST_SHAKE_BASE = 12;
const BUST_SHAKE_MAX = 22;
const BUST_SLOW_MO_SCALE = 0.25;
const BUST_SLOW_MO_DURATION = 0.9;
const BUST_FLOAT_LIFE = 2.2;
const BUST_FLOAT_SIZE_BASE = 26;
const BUST_FLOAT_SIZE_MAX = 44;

const ORB_R: Record<OrbKind, number> = { normal: 16, big: 22, golden: 18, dud: 15 };
const ORB_VALUE: Record<OrbKind, number> = { normal: 10, big: 25, golden: 100, dud: 0 };
const ORB_COLOR: Record<OrbKind, string> = { normal: '#22d3ee', big: '#ff9f1c', golden: '#ffd32a', dud: '#e5484d' };

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
  size: number;
}

type Phase = 'menu' | 'playing' | 'over';
type PushUrgency = 'safe' | 'urgent' | 'critical';

export class Game {
  private ctx: CanvasRenderingContext2D;
  private hud: HudRefs;
  private endScreen: EndScreen;
  private sfx = new Sfx();

  private phase: Phase = 'menu';
  private timeLeft = ROUND_SECONDS;
  private banked = 0;
  private pot = 0;
  private mult = 1;
  private multProgress = 0;
  private lastChainSize = 0;
  private lastChainShake = 0;
  private chains = 0;
  private bestChain = 0;
  private busts = 0;
  private lastBustLoss = 0;
  private lastBustReason = '';

  private orbs: Orb[] = [];
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private spawnTimer = 0;
  private goldenTimer = GOLDEN_EVERY;
  private pushTimer = 0;
  private pushTickTimer = 0;
  private pushTickCount = 0;
  private lastPushUrgency: PushUrgency | null = null;
  private shake = 0;
  private timeScale = 1;
  private slowTimer = 0;
  private nextId = 1;
  private raf = 0;
  private last = 0;
  private lastBreakdown: ScoreBreakdown | null = null;

  constructor(canvas: HTMLCanvasElement, hud: HudRefs, endScreen: EndScreen) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d not supported');
    this.ctx = ctx;
    this.hud = hud;
    this.endScreen = endScreen;
  }

  start(): void {
    this.phase = 'playing';
    this.timeLeft = ROUND_SECONDS;
    this.banked = 0;
    this.pot = 0;
    this.mult = 1;
    this.multProgress = 0;
    this.lastChainSize = 0;
    this.lastChainShake = 0;
    this.chains = 0;
    this.bestChain = 0;
    this.busts = 0;
    this.lastBustLoss = 0;
    this.lastBustReason = '';
    this.orbs = [];
    this.particles = [];
    this.floaters = [];
    this.spawnTimer = 0;
    this.goldenTimer = GOLDEN_EVERY;
    this.pushTimer = 0;
    this.pushTickTimer = 0;
    this.pushTickCount = 0;
    this.lastPushUrgency = null;
    this.shake = 0;
    this.timeScale = 1;
    this.slowTimer = 0;
    this.lastBreakdown = null;
    for (let i = 0; i < 10; i++) this.spawnOrb();
    this.sfx.unlock();
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    const loop = (t: number): void => {
      const rawDt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
      const dt = rawDt * this.timeScale;
      if (this.slowTimer > 0) {
        this.slowTimer -= rawDt;
        if (this.slowTimer <= 0) this.timeScale = 1;
      }
      if (this.phase === 'playing') this.update(dt);
      this.render();
      if (this.phase !== 'over') this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Click at canvas coords (960x540 space). */
  click(x: number, y: number): void {
    if (this.phase !== 'playing') return;
    this.sfx.unlock();
    let best: Orb | null = null;
    let bestD = Infinity;
    for (const o of this.orbs) {
      const d = Math.hypot(o.x - x, o.y - y);
      if (d <= o.r + 6 && d < bestD) {
        best = o;
        bestD = d;
      }
    }
    if (!best) return;
    if (best.kind === 'dud') {
      this.removeOrb(best);
      this.burst(best.x, best.y, '#e5484d', 14);
      this.bustPot('Clicked a DUD');
      return;
    }
    // Chain: flood fill from the clicked orb through orbs within range.
    const chained: Orb[] = [];
    const queue: Orb[] = [best];
    const seen = new Set<number>([best.id]);
    while (queue.length > 0) {
      const cur = queue.pop() as Orb;
      chained.push(cur);
      for (const o of this.orbs) {
        if (seen.has(o.id)) continue;
        if (Math.hypot(o.x - cur.x, o.y - cur.y) <= CHAIN_RADIUS + o.r) {
          seen.add(o.id);
          queue.push(o);
        }
      }
    }
    const effectChainSize = Math.min(chained.length, CHAIN_EFFECT_ORB_CAP);
    const chainParticleCount = Math.min(
      CHAIN_PARTICLE_MAX,
      CHAIN_PARTICLE_BASE + Math.floor(effectChainSize * CHAIN_PARTICLE_PER_ORB),
    );
    let sum = 0;
    let hasGolden = false;
    for (const o of chained) {
      sum += o.value;
      if (o.kind === 'golden') hasGolden = true;
      this.burst(o.x, o.y, ORB_COLOR[o.kind], o.kind === 'golden' ? GOLDEN_PARTICLE_COUNT : chainParticleCount);
      this.removeOrb(o);
    }
    const points = sum * this.mult;
    this.pot += points;
    this.chains += 1;
    this.bestChain = Math.max(this.bestChain, points);
    this.floaters.push({
      x: best.x,
      y: best.y - 20,
      text: `+${points}`,
      life: 1.1,
      color: hasGolden ? '#ffd32a' : '#ffffff',
      size: Math.min(CHAIN_FLOAT_MAX, CHAIN_FLOAT_BASE + effectChainSize * CHAIN_FLOAT_PER_ORB),
    });
    this.lastChainSize = chained.length;
    this.shake = Math.min(CHAIN_SHAKE_MAX, CHAIN_SHAKE_BASE + effectChainSize * CHAIN_SHAKE_PER_ORB);
    this.lastChainShake = this.shake;
    if (hasGolden) this.sfx.golden();
    else if (chained.length > 1) this.sfx.chain(chained.length);
    else this.sfx.pop();
    if (this.mult === 1) {
      this.mult = Math.min(this.mult + 1, MULT_MAX);
    } else if (this.mult < MULT_MAX) {
      this.multProgress += 1;
      if (this.multProgress >= MULT_CHAIN_STEP) {
        this.mult += 1;
        this.multProgress = 0;
      }
    }
    this.pushTimer = PUSH_WINDOW;
    this.pushTickTimer = 0;
    this.syncHud();
  }

  bank(): void {
    if (this.phase !== 'playing' || this.pot <= 0) return;
    this.banked += this.pot;
    this.floaters.push({
      x: W / 2,
      y: H / 2 - 40,
      text: `BANKED +${this.pot}`,
      life: 1.2,
      color: '#7cfc98',
      size: BANK_FLOAT_SIZE,
    });
    this.pot = 0;
    this.mult = 1;
    this.multProgress = 0;
    this.pushTimer = 0;
    this.pushTickTimer = 0;
    this.sfx.bank();
    this.syncHud();
  }

  saveScore(name: string): ScoreEntry[] {
    return storeScore(name, this.banked, this.banked >= WIN_SCORE);
  }

  private bustPot(reason: string): void {
    if (this.pot <= 0) return;
    const lostPot = this.pot;
    const impact = Math.min(1, lostPot / BUST_IMPACT_POT_CAP);
    this.busts += 1;
    this.lastBustLoss = lostPot;
    this.lastBustReason = reason;
    this.floaters.push({
      x: W / 2,
      y: H / 2 - 40,
      text: `BUST! -${lostPot} · ${reason}`,
      life: BUST_FLOAT_LIFE,
      color: '#e5484d',
      size: BUST_FLOAT_SIZE_BASE + impact * (BUST_FLOAT_SIZE_MAX - BUST_FLOAT_SIZE_BASE),
    });
    this.pot = 0;
    this.mult = 1;
    this.multProgress = 0;
    this.pushTimer = 0;
    this.pushTickTimer = 0;
    this.shake = BUST_SHAKE_BASE + impact * (BUST_SHAKE_MAX - BUST_SHAKE_BASE);
    this.timeScale = BUST_SLOW_MO_SCALE;
    this.slowTimer = BUST_SLOW_MO_DURATION;
    this.sfx.bust(impact);
    this.syncHud();
  }

  private update(dt: number): void {
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.endRound();
      return;
    }
    for (const o of this.orbs) {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.x < o.r || o.x > W - o.r) o.vx *= -1;
      if (o.y < o.r || o.y > H - o.r) o.vy *= -1;
      o.x = Math.max(o.r, Math.min(W - o.r, o.x));
      o.y = Math.max(o.r, Math.min(H - o.r, o.y));
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = SPAWN_INTERVAL;
      if (this.orbs.length < ORB_TARGET + 4) this.spawnOrb();
    }
    this.goldenTimer -= dt;
    if (this.goldenTimer <= 0) {
      this.goldenTimer = GOLDEN_EVERY;
      this.spawnOrb('golden');
    }
    if (this.pot > 0) {
      this.pushTimer -= dt;
      if (this.pushTimer <= PUSH_URGENCY_START) {
        this.pushTickTimer -= dt;
        if (this.pushTickTimer <= 0) {
          const critical = this.pushTimer <= PUSH_CRITICAL;
          this.sfx.tick(critical);
          this.pushTickCount += 1;
          this.pushTickTimer = critical ? PUSH_TICK_CRITICAL_INTERVAL : PUSH_TICK_INTERVAL;
        }
      }
      if (this.pushTimer <= 0) this.bustPot('Push timer ran out');
    }
    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      p.life -= dt;
      return p.life > 0;
    });
    this.floaters = this.floaters.filter((f) => {
      f.y -= 30 * dt;
      f.life -= dt;
      return f.life > 0;
    });
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
    this.syncHud();
  }

  private endRound(): void {
    this.phase = 'over';
    cancelAnimationFrame(this.raf);
    // Round end auto-banks whatever is left in the pot.
    if (this.pot > 0) {
      this.banked += this.pot;
      this.pot = 0;
      this.mult = 1;
      this.multProgress = 0;
    }
    const win = this.banked >= WIN_SCORE;
    this.lastBreakdown = {
      total: this.banked,
      banked: this.banked,
      bestChain: this.bestChain,
      chains: this.chains,
      busts: this.busts,
      win,
      reason: win
        ? `Banked ${this.banked} — nice run!`
        : `Banked ${this.banked}. Push harder next time.`,
    };
    if (win) this.sfx.win();
    else this.sfx.lose();
    this.endScreen.show(this.lastBreakdown, loadTop5(), qualifies(this.banked));
  }

  private spawnOrb(kind?: OrbKind, x?: number, y?: number): Orb {
    const k: OrbKind = kind ?? this.pickKind();
    const angle = Math.random() * Math.PI * 2;
    const speed = ORB_SPEED_MIN + Math.random() * (ORB_SPEED_MAX - ORB_SPEED_MIN);
    const orb: Orb = {
      id: this.nextId++,
      kind: k,
      x: x ?? (40 + Math.random() * (W - 80)),
      y: y ?? (40 + Math.random() * (H - 80)),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: ORB_R[k],
      value: ORB_VALUE[k],
    };
    this.orbs.push(orb);
    return orb;
  }

  private pickKind(): OrbKind {
    const roll = Math.random();
    const elapsed = ROUND_SECONDS - this.timeLeft;
    const dudChance =
      elapsed < DUD_START
        ? 0
        : Math.min(DUD_MAX_CHANCE, DUD_BASE_CHANCE + (elapsed - DUD_START) * DUD_RAMP_PER_SECOND);
    if (roll < dudChance) return 'dud';
    if (roll < dudChance + BIG_ORB_CHANCE) return 'big';
    return 'normal';
  }

  private removeOrb(orb: Orb): void {
    this.orbs = this.orbs.filter((o) => o.id !== orb.id);
  }

  private burst(x: number, y: number, color: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 180;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.5 + Math.random() * 0.4,
        max: 0.9,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  private render(): void {
    const { ctx } = this;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0d1026');
    grad.addColorStop(1, '#131a3a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    for (const o of this.orbs) {
      const pulse = o.kind === 'golden' ? 1 + Math.sin(performance.now() / 150) * 0.15 : 1;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * pulse, 0, Math.PI * 2);
      ctx.fillStyle = ORB_COLOR[o.kind];
      ctx.shadowColor = ORB_COLOR[o.kind];
      ctx.shadowBlur = o.kind === 'dud' ? 4 : 14;
      ctx.fill();
      ctx.shadowBlur = 0;
      if (o.kind === 'dud') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(o.x - 6, o.y - 6);
        ctx.lineTo(o.x + 6, o.y + 6);
        ctx.moveTo(o.x + 6, o.y - 6);
        ctx.lineTo(o.x - 6, o.y + 6);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.fillStyle = f.color;
      ctx.font = `bold ${f.size}px system-ui, sans-serif`;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    this.syncHud();
  }

  private getPushUrgency(): PushUrgency {
    if (this.phase !== 'playing' || this.pot <= 0) return 'safe';
    if (this.pushTimer <= PUSH_CRITICAL) return 'critical';
    if (this.pushTimer <= PUSH_URGENCY_START) return 'urgent';
    return 'safe';
  }

  private syncHud(): void {
    this.hud.timer.textContent = String(Math.ceil(this.timeLeft));
    this.hud.score.textContent = String(this.banked);
    this.hud.pot.textContent = String(this.pot);
    this.hud.mult.textContent = `×${this.mult}`;
    const pushing = this.phase === 'playing' && this.pot > 0;
    this.hud.pushWrap.classList.toggle('hidden', !pushing);
    const urgency = this.getPushUrgency();
    if (this.lastPushUrgency !== urgency) {
      this.hud.pushWrap.dataset.urgency = urgency;
      const pushLabel = this.hud.pushWrap.querySelector<HTMLElement>('.hud-label');
      if (pushLabel) pushLabel.textContent = urgency === 'critical' ? 'BANK NOW!' : urgency === 'urgent' ? 'HURRY!' : 'PUSH!';
      this.hud.bankBtn.classList.toggle('urgent', urgency === 'urgent');
      this.hud.bankBtn.classList.toggle('critical', urgency === 'critical');
      const pulseDuration = urgency === 'critical' ? PUSH_TICK_CRITICAL_INTERVAL : PUSH_TICK_INTERVAL;
      this.hud.pushWrap.style.setProperty('--urgency-pulse-duration', `${pulseDuration}s`);
      this.hud.bankBtn.style.setProperty('--urgency-pulse-duration', `${pulseDuration}s`);
      this.lastPushUrgency = urgency;
    }
    if (pushing) {
      const frac = Math.max(0, this.pushTimer / PUSH_WINDOW);
      this.hud.pushFill.style.width = `${Math.round(frac * 100)}%`;
      this.hud.pushFill.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
      this.hud.pushNum.textContent = this.pushTimer.toFixed(1);
    }
    this.hud.bankBtn.classList.toggle('disabled', this.pot <= 0);
  }

  // ---- Test-only hooks for the Playwright smoke test. ----
  debugState(): {
    phase: string;
    timeLeft: number;
    banked: number;
    pot: number;
    mult: number;
    pushTimer: number;
    pushUrgency: PushUrgency;
    pushTicks: number;
    chains: number;
    busts: number;
    lastChainSize: number;
    lastChainShake: number;
    lastBustLoss: number;
    lastBustReason: string;
    orbs: { id: number; kind: OrbKind; x: number; y: number; r: number }[];
  } {
    return {
      phase: this.phase,
      timeLeft: Math.round(this.timeLeft * 10) / 10,
      banked: this.banked,
      pot: this.pot,
      mult: this.mult,
      pushTimer: Math.round(this.pushTimer * 10) / 10,
      pushUrgency: this.getPushUrgency(),
      pushTicks: this.pushTickCount,
      chains: this.chains,
      busts: this.busts,
      lastChainSize: this.lastChainSize,
      lastChainShake: Math.round(this.lastChainShake * 10) / 10,
      lastBustLoss: this.lastBustLoss,
      lastBustReason: this.lastBustReason,
      orbs: this.orbs.map((o) => ({
        id: o.id,
        kind: o.kind,
        x: Math.round(o.x),
        y: Math.round(o.y),
        r: o.r,
      })),
    };
  }

  debugSpawn(kind: OrbKind, x?: number, y?: number): { id: number; x: number; y: number } {
    const o = this.spawnOrb(kind, x, y);
    return { id: o.id, x: Math.round(o.x), y: Math.round(o.y) };
  }

  debugClick(x: number, y: number): void {
    this.click(x, y);
  }

  debugBank(): void {
    this.bank();
  }

  debugClear(): void {
    this.orbs = [];
  }

  debugSetTimeLeft(s: number): void {
    this.timeLeft = s;
  }

  debugSetPushTimer(s: number): void {
    this.pushTimer = Math.max(0, s);
    this.pushTickTimer = 0;
    this.syncHud();
  }

  debugBreakdown(): ScoreBreakdown {
    return (
      this.lastBreakdown ?? {
        total: this.banked,
        banked: this.banked,
        bestChain: this.bestChain,
        chains: this.chains,
        busts: this.busts,
        win: false,
        reason: 'round in progress',
      }
    );
  }
}
