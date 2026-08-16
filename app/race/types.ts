import type { PlayerStance } from "../game/config";

export type RaceRoomStatus = "waiting" | "countdown" | "running" | "finished";
export type RaceOutcome =
  | "finish"
  | "distance"
  | "distance-draw"
  | "collision-draw";

export interface RacePlayerSnapshot {
  slot: 1 | 2;
  name: string;
  ready: boolean;
  distance: number;
  x: number;
  speed: number;
  edge: -1 | 1;
  stance: PlayerStance;
  airborne: boolean;
  alive: boolean;
  finishedAt: number | null;
  updatedAt: number;
}

export interface RaceRoomSnapshot {
  code: string;
  targetDistance: number;
  seed: number;
  status: RaceRoomStatus;
  startsAt: number | null;
  outcome: RaceOutcome | null;
  winnerSlot: 1 | 2 | null;
  players: RacePlayerSnapshot[];
}

export interface RaceCredentials {
  code: string;
  token: string;
  slot: 1 | 2;
}

export interface RaceLocalSnapshot {
  distance: number;
  x: number;
  speed: number;
  edge: -1 | 1;
  stance: PlayerStance;
  airborne: boolean;
  alive: boolean;
}
