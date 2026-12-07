// Shared types for BOOM OR BUST.

export type OrbKind = 'normal' | 'big' | 'golden' | 'dud';

export interface Orb {
  id: number;
  kind: OrbKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  value: number;
}

export interface ScoreEntry {
  name: string;
  score: number;
  win: boolean;
}

export interface ScoreBreakdown {
  total: number;
  banked: number;
  bestChain: number;
  chains: number;
  busts: number;
  win: boolean;
  reason: string;
}
