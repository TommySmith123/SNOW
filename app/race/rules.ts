import type { RaceOutcome, RaceRoomStatus } from "./types";

export const DEFAULT_TARGET_DISTANCE = 3000;
export const MIN_TARGET_DISTANCE = 500;
export const MAX_TARGET_DISTANCE = 20_000;

export interface ResultPlayer {
  slot: number;
  distance: number;
  alive: boolean;
  finishedAt: number | null;
}

export interface RaceDecision {
  status: RaceRoomStatus;
  outcome: RaceOutcome | null;
  winnerSlot: number | null;
}

export function normalizeTargetDistance(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TARGET_DISTANCE;
  return Math.min(MAX_TARGET_DISTANCE, Math.max(MIN_TARGET_DISTANCE, Math.round(parsed)));
}

export function decideRaceResult(
  players: ResultPlayer[],
  targetDistance: number,
  collisionDraw = false,
): RaceDecision {
  if (collisionDraw && players.length === 2 && players.every((player) => !player.alive)) {
    return { status: "finished", outcome: "collision-draw", winnerSlot: null };
  }

  const finishers = players.filter(
    (player) => player.finishedAt !== null || player.distance >= targetDistance,
  );
  if (finishers.length > 0) {
    finishers.sort((a, b) => {
      const timeA = a.finishedAt ?? Number.MAX_SAFE_INTEGER;
      const timeB = b.finishedAt ?? Number.MAX_SAFE_INTEGER;
      return timeA - timeB;
    });
    if (
      finishers.length === 2 &&
      finishers[0].finishedAt !== null &&
      finishers[0].finishedAt === finishers[1].finishedAt
    ) {
      return { status: "finished", outcome: "distance-draw", winnerSlot: null };
    }
    return { status: "finished", outcome: "finish", winnerSlot: finishers[0].slot };
  }

  if (players.length === 2 && players.every((player) => !player.alive)) {
    const [first, second] = players;
    if (Math.abs(first.distance - second.distance) < 0.5) {
      return { status: "finished", outcome: "distance-draw", winnerSlot: null };
    }
    return {
      status: "finished",
      outcome: "distance",
      winnerSlot: first.distance > second.distance ? first.slot : second.slot,
    };
  }

  return { status: "running", outcome: null, winnerSlot: null };
}
