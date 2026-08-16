import { env } from "cloudflare:workers";
import { GAME, type PlayerStance } from "../../game/config";
import { decideRaceResult, normalizeTargetDistance } from "../../race/rules";
import type {
  RaceOutcome,
  RacePlayerSnapshot,
  RaceRoomSnapshot,
  RaceRoomStatus,
} from "../../race/types";

export const dynamic = "force-dynamic";

type D1Result<T> = { results?: T[] };

interface RoomRow {
  code: string;
  target_distance: number;
  seed: number;
  status: RaceRoomStatus;
  starts_at: number | null;
  outcome: RaceOutcome | null;
  winner_slot: 1 | 2 | null;
}

interface PlayerRow {
  room_code: string;
  slot: 1 | 2;
  token: string;
  name: string;
  ready: number;
  distance: number;
  x: number;
  speed: number;
  edge: -1 | 1;
  stance: PlayerStance;
  airborne: number;
  alive: number;
  finished_at: number | null;
  updated_at: number;
}

const noStoreHeaders = { "Cache-Control": "no-store" };

function db(): D1Database {
  if (!env.DB) throw new Error("联机房间数据库暂时不可用");
  return env.DB;
}

async function ensureSchema() {
  const database = db();
  await database.batch([
    database.prepare(`CREATE TABLE IF NOT EXISTS race_rooms (
      code TEXT PRIMARY KEY,
      target_distance INTEGER NOT NULL,
      seed INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'waiting',
      starts_at INTEGER,
      outcome TEXT,
      winner_slot INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS race_players (
      room_code TEXT NOT NULL,
      slot INTEGER NOT NULL,
      token TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      ready INTEGER NOT NULL DEFAULT 0,
      distance REAL NOT NULL DEFAULT 0,
      x REAL NOT NULL,
      speed REAL NOT NULL DEFAULT 52,
      edge INTEGER NOT NULL DEFAULT 1,
      stance TEXT NOT NULL DEFAULT 'coast',
      airborne INTEGER NOT NULL DEFAULT 0,
      alive INTEGER NOT NULL DEFAULT 1,
      finished_at INTEGER,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (room_code, slot)
    )`),
    database.prepare(
      "CREATE INDEX IF NOT EXISTS idx_race_players_room ON race_players(room_code)",
    ),
  ]);
}

function cleanName(value: unknown): string {
  const name = typeof value === "string" ? value.trim().slice(0, 12) : "";
  return name || "雪友";
}

function roomCode(value: unknown): string {
  return typeof value === "string"
    ? value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)
    : "";
}

function randomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function randomToken(): string {
  return `${crypto.randomUUID()}-${crypto.randomUUID()}`;
}

async function queryRoom(code: string): Promise<RoomRow | null> {
  return (
    (await db()
      .prepare("SELECT * FROM race_rooms WHERE code = ?")
      .bind(code)
      .first<RoomRow>()) ?? null
  );
}

async function queryPlayers(code: string): Promise<PlayerRow[]> {
  const result = (await db()
    .prepare("SELECT * FROM race_players WHERE room_code = ? ORDER BY slot")
    .bind(code)
    .all<PlayerRow>()) as D1Result<PlayerRow>;
  return result.results ?? [];
}

function playerSnapshot(player: PlayerRow): RacePlayerSnapshot {
  return {
    slot: player.slot,
    name: player.name,
    ready: Boolean(player.ready),
    distance: Math.max(0, player.distance),
    x: player.x,
    speed: player.speed,
    edge: player.edge,
    stance: player.stance,
    airborne: Boolean(player.airborne),
    alive: Boolean(player.alive),
    finishedAt: player.finished_at,
    updatedAt: player.updated_at,
  };
}

async function snapshot(code: string): Promise<RaceRoomSnapshot | null> {
  let room = await queryRoom(code);
  if (!room) return null;
  const now = Date.now();
  if (room.status === "countdown" && room.starts_at !== null && now >= room.starts_at) {
    await db()
      .prepare("UPDATE race_rooms SET status = 'running', updated_at = ? WHERE code = ? AND status = 'countdown'")
      .bind(now, code)
      .run();
    room = (await queryRoom(code)) ?? room;
  }
  return {
    code: room.code,
    targetDistance: room.target_distance,
    seed: room.seed,
    status: room.status,
    startsAt: room.starts_at,
    outcome: room.outcome,
    winnerSlot: room.winner_slot,
    players: (await queryPlayers(code)).map(playerSnapshot),
  };
}

async function authenticatedPlayer(code: string, token: unknown): Promise<PlayerRow | null> {
  if (typeof token !== "string" || token.length < 20) return null;
  return (
    (await db()
      .prepare("SELECT * FROM race_players WHERE room_code = ? AND token = ?")
      .bind(code, token)
      .first<PlayerRow>()) ?? null
  );
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: noStoreHeaders });
}

async function createRoom(payload: Record<string, unknown>) {
  const targetDistance = normalizeTargetDistance(payload.targetDistance);
  const name = cleanName(payload.name);
  const now = Date.now();
  const token = randomToken();
  let code = randomCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const exists = await queryRoom(code);
    if (!exists) break;
    code = randomCode();
  }
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] % 2_147_483_646 + 1;
  await db().batch([
    db()
      .prepare(`INSERT INTO race_rooms
        (code, target_distance, seed, status, created_at, updated_at)
        VALUES (?, ?, ?, 'waiting', ?, ?)`)
      .bind(code, targetDistance, seed, now, now),
    db()
      .prepare(`INSERT INTO race_players
        (room_code, slot, token, name, x, updated_at)
        VALUES (?, 1, ?, ?, ?, ?)`)
      .bind(code, token, name, GAME.width / 2 - 58, now),
  ]);
  return json({ room: await snapshot(code), credentials: { code, token, slot: 1 } }, 201);
}

async function joinRoom(payload: Record<string, unknown>) {
  const code = roomCode(payload.code);
  const room = await queryRoom(code);
  if (!room) return json({ error: "没有找到这个房间" }, 404);
  if (room.status !== "waiting") return json({ error: "比赛已经开始" }, 409);
  const players = await queryPlayers(code);
  if (players.length >= 2) return json({ error: "房间已经满员" }, 409);
  const token = randomToken();
  const now = Date.now();
  await db()
    .prepare(`INSERT INTO race_players
      (room_code, slot, token, name, x, edge, updated_at)
      VALUES (?, 2, ?, ?, ?, -1, ?)`)
    .bind(code, token, cleanName(payload.name), GAME.width / 2 + 58, now)
    .run();
  return json({ room: await snapshot(code), credentials: { code, token, slot: 2 } }, 201);
}

async function setReady(payload: Record<string, unknown>) {
  const code = roomCode(payload.code);
  const player = await authenticatedPlayer(code, payload.token);
  if (!player) return json({ error: "房间身份已失效" }, 401);
  const room = await queryRoom(code);
  if (!room || room.status !== "waiting") return json({ error: "当前不能修改准备状态" }, 409);
  const ready = payload.ready === true;
  const now = Date.now();
  await db()
    .prepare("UPDATE race_players SET ready = ?, updated_at = ? WHERE room_code = ? AND slot = ?")
    .bind(ready ? 1 : 0, now, code, player.slot)
    .run();
  const players = await queryPlayers(code);
  if (players.length === 2 && players.every((item) => Boolean(item.ready))) {
    await db()
      .prepare(`UPDATE race_rooms
        SET status = 'countdown', starts_at = ?, updated_at = ?
        WHERE code = ? AND status = 'waiting'`)
      .bind(now + 4_500, now, code)
      .run();
  }
  return json({ room: await snapshot(code) });
}

async function setTarget(payload: Record<string, unknown>) {
  const code = roomCode(payload.code);
  const player = await authenticatedPlayer(code, payload.token);
  if (!player || player.slot !== 1) return json({ error: "只有房主可以设置终点" }, 403);
  const room = await queryRoom(code);
  const players = await queryPlayers(code);
  if (!room || room.status !== "waiting" || players.some((item) => Boolean(item.ready))) {
    return json({ error: "有人准备后不能修改终点" }, 409);
  }
  await db()
    .prepare("UPDATE race_rooms SET target_distance = ?, updated_at = ? WHERE code = ?")
    .bind(normalizeTargetDistance(payload.targetDistance), Date.now(), code)
    .run();
  return json({ room: await snapshot(code) });
}

async function updateRace(payload: Record<string, unknown>) {
  const code = roomCode(payload.code);
  const player = await authenticatedPlayer(code, payload.token);
  if (!player) return json({ error: "房间身份已失效" }, 401);
  const room = await queryRoom(code);
  if (!room) return json({ error: "房间已关闭" }, 404);
  if (room.status === "finished") return json({ room: await snapshot(code) });
  if (room.status === "waiting") return json({ error: "比赛尚未开始" }, 409);
  const now = Date.now();
  if (room.status === "countdown" && room.starts_at !== null && now < room.starts_at) {
    return json({ room: await snapshot(code) });
  }

  const state = (payload.state ?? {}) as Record<string, unknown>;
  const elapsedSeconds = Math.max(0.12, (now - player.updated_at) / 1000);
  const maxAdvance = Math.max(5, elapsedSeconds * ((GAME.maxSpeed + 8) / 3.6) * 1.45);
  const requestedDistance = Math.max(player.distance, Number(state.distance) || 0);
  const distance = Math.min(
    room.target_distance + 5,
    player.distance + maxAdvance,
    requestedDistance,
  );
  const x = Math.min(GAME.width - 35, Math.max(35, Number(state.x) || player.x));
  const speed = Math.min(GAME.maxSpeed + 8, Math.max(0, Number(state.speed) || 0));
  const edge = state.edge === -1 ? -1 : 1;
  const stance: PlayerStance =
    state.stance === "tuck" || state.stance === "brake" ? state.stance : "coast";
  const alive = player.alive === 0 ? false : state.alive !== false;
  const finishedAt = distance >= room.target_distance ? player.finished_at ?? now : null;
  await db()
    .prepare(`UPDATE race_players SET
      distance = ?, x = ?, speed = ?, edge = ?, stance = ?, airborne = ?,
      alive = ?, finished_at = ?, updated_at = ?
      WHERE room_code = ? AND slot = ?`)
    .bind(
      distance,
      x,
      speed,
      edge,
      stance,
      state.airborne === true ? 1 : 0,
      alive ? 1 : 0,
      finishedAt,
      now,
      code,
      player.slot,
    )
    .run();

  let players = await queryPlayers(code);
  const staleAlivePlayers = players.filter(
    (item) => item.slot !== player.slot && item.alive && now - item.updated_at > 10_000,
  );
  if (staleAlivePlayers.length > 0) {
    await db()
      .prepare("UPDATE race_players SET alive = 0, updated_at = ? WHERE room_code = ? AND slot = ?")
      .bind(now, code, staleAlivePlayers[0].slot)
      .run();
    players = await queryPlayers(code);
  }
  const fresh = players.every((item) => now - item.updated_at < 900);
  const collision =
    players.length === 2 &&
    room.starts_at !== null &&
    now - room.starts_at > 1_500 &&
    fresh &&
    players.every((item) => Boolean(item.alive) && !Boolean(item.airborne)) &&
    Math.abs(players[0].distance - players[1].distance) < 2.4 &&
    Math.abs(players[0].x - players[1].x) < 28;
  if (collision) {
    await db()
      .prepare("UPDATE race_players SET alive = 0, updated_at = ? WHERE room_code = ?")
      .bind(now, code)
      .run();
    players = await queryPlayers(code);
  }

  const decision = decideRaceResult(
    players.map((item) => ({
      slot: item.slot,
      distance: item.distance,
      alive: Boolean(item.alive),
      finishedAt: item.finished_at,
    })),
    room.target_distance,
    collision,
  );
  if (decision.status === "finished") {
    await db()
      .prepare(`UPDATE race_rooms SET
        status = 'finished', outcome = ?, winner_slot = ?, updated_at = ?
        WHERE code = ? AND status != 'finished'`)
      .bind(decision.outcome, decision.winnerSlot, now, code)
      .run();
  } else {
    await db()
      .prepare("UPDATE race_rooms SET status = 'running', updated_at = ? WHERE code = ?")
      .bind(now, code)
      .run();
  }
  return json({ room: await snapshot(code) });
}

export async function POST(request: Request) {
  try {
    await ensureSchema();
    const payload = (await request.json()) as Record<string, unknown>;
    switch (payload.action) {
      case "create":
        return createRoom(payload);
      case "join":
        return joinRoom(payload);
      case "ready":
        return setReady(payload);
      case "target":
        return setTarget(payload);
      case "update":
        return updateRace(payload);
      case "poll": {
        const code = roomCode(payload.code);
        const player = await authenticatedPlayer(code, payload.token);
        if (!player) return json({ error: "房间身份已失效" }, 401);
        return json({ room: await snapshot(code) });
      }
      default:
        return json({ error: "未知的房间操作" }, 400);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "联机服务暂时不可用";
    return json({ error: message }, 500);
  }
}
