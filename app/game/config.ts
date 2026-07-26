export const GAME = {
  width: 540,
  height: 960,
  playerY: 638,
  minSpeed: 30,
  cruiseSpeed: 52,
  maxSpeed: 104,
  acceleration: 28,
  braking: 46,
  cruiseReturn: 9,
  lateralSpeed: 116,
  edgeAcceleration: 610,
  airControl: 0.08,
  jumpDuration: 0.86,
  jumpHeight: 78,
  jumpRecovery: 0.12,
  rockInvulnerability: 0.75,
  crashDuration: 1.15,
  metersToPixels: 3.35,
  trackWidthStart: 400,
  trackWidthMin: 300,
  playerRadius: 17,
  spawnAheadMeters: 310,
  cleanupBehindMeters: 125,
  firstObstacleAt: 42,
} as const;

export type GameStatus =
  | "START"
  | "COUNTDOWN"
  | "PLAYING"
  | "PAUSED"
  | "CRASHED"
  | "GAME_OVER";

export type ObstacleType = "tree" | "smallRock" | "largeRock" | "crevasse";

export interface Obstacle {
  id: number;
  type: ObstacleType;
  distance: number;
  lane: number;
  width: number;
  height: number;
  hit?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

export interface GameModel {
  status: GameStatus;
  distance: number;
  speed: number;
  best: number;
  isNewBest: boolean;
  playerX: number;
  lateralVelocity: number;
  edge: -1 | 1;
  queuedEdge: -1 | 1;
  jumpTime: number;
  jumpCooldown: number;
  invulnerable: number;
  crashTime: number;
  countdown: number;
  nextSpawn: number;
  obstacleId: number;
  obstacles: Obstacle[];
  particles: Particle[];
  shake: number;
  lastTrackCenter: number;
  seed: number;
}

export interface InputState {
  accelerate: boolean;
  brake: boolean;
}
