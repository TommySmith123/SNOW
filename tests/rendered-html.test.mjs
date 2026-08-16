import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const rulesUrl = new URL("../app/race/rules.ts", import.meta.url);

test("build contains the Snowline mode hub", async () => {
  const [layout, hub, worker] = await Promise.all([
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GameHub.tsx", import.meta.url), "utf8"),
    readFile(new URL("../dist/server/index.js", import.meta.url), "utf8"),
  ]);
  assert.match(layout, /雪线 Snowline — 无尽滑雪与双人竞速/);
  assert.match(hub, /标准无尽模式/);
  assert.match(hub, /双人竞速模式/);
  assert.match(worker, /createRoom/);
  assert.doesNotMatch(`${layout}\n${hub}`, /codex-preview|react-loading-skeleton/i);
});

test("keeps core game contracts explicit and configurable", async () => {
  const [config, engine, game, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/game/config.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/game/engine.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/game/SnowGame.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(config, /minSpeed:\s*30/);
  assert.match(config, /edgeAcceleration/);
  assert.match(config, /jumpDuration/);
  assert.match(config, /boundaryTurnLock/);
  assert.match(config, /trackSampleMeters/);
  assert.match(config, /treeColliderX/);
  assert.match(config, /"START"[\s\S]*"COUNTDOWN"[\s\S]*"PLAYING"/);
  assert.match(engine, /localStorage\.getItem\("snowline-best"\)/);
  assert.match(engine, /spawnPattern/);
  assert.match(engine, /trackWidth/);
  assert.match(game, /event\.repeat/);
  assert.match(game, /Math\.min\(0\.034/);
  assert.match(game, /visibilitychange/);
  assert.match(game, /obstacle\.type === "crevasse"/);
  assert.match(game, /Only the clearly marked trunk base is solid/);
  assert.match(game, /model\.edge = inward/);
  assert.match(game, /model\.queuedEdge = inward/);
  assert.match(game, /model\.trackMarks\.push/);
  assert.match(game, /model\.stance = "tuck"/);
  assert.match(game, /model\.stance = "brake"/);
  assert.doesNotMatch(game, /offTrack > 68/);
  assert.match(layout, /lang="zh-CN"/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
});

test("keeps endless and two-player race modes independent", async () => {
  const [page, hub, lobby, hosting] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GameHub.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/race/RaceLobby.tsx", import.meta.url), "utf8"),
    readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"),
  ]);

  assert.match(page, /GameHub/);
  assert.match(hub, /标准无尽模式/);
  assert.match(hub, /双人竞速模式/);
  assert.match(lobby, /默认.*3000|3000.*默认/);
  assert.match(lobby, /5000/);
  assert.match(lobby, /创建房间/);
  assert.match(lobby, /加入房间/);
  assert.deepEqual(JSON.parse(hosting).d1, "DB");
});

test("race result rules cover finish, distance and collision draws", async () => {
  const { decideRaceResult, normalizeTargetDistance } = await import(
    `${rulesUrl.href}?test=${Date.now()}`
  );

  assert.equal(normalizeTargetDistance(undefined), 3000);
  assert.equal(normalizeTargetDistance(120), 500);
  assert.equal(normalizeTargetDistance(99999), 20000);

  const alive = (slot, distance) => ({
    slot,
    distance,
    alive: true,
    finishedAt: null,
  });
  const dead = (slot, distance) => ({
    slot,
    distance,
    alive: false,
    finishedAt: null,
  });

  assert.deepEqual(
    decideRaceResult([dead(1, 1200), dead(2, 1450)], 3000),
    { status: "finished", outcome: "distance", winnerSlot: 2 },
  );
  assert.deepEqual(
    decideRaceResult([dead(1, 1550), dead(2, 1550)], 3000),
    { status: "finished", outcome: "distance-draw", winnerSlot: null },
  );
  assert.deepEqual(
    decideRaceResult([dead(1, 900), alive(2, 850)], 3000),
    { status: "running", outcome: null, winnerSlot: null },
  );
  assert.deepEqual(
    decideRaceResult(
      [alive(1, 3000), { ...alive(2, 2980), finishedAt: null }],
      3000,
    ),
    { status: "finished", outcome: "finish", winnerSlot: 1 },
  );
  assert.deepEqual(
    decideRaceResult([dead(1, 800), dead(2, 801)], 3000, true),
    { status: "finished", outcome: "collision-draw", winnerSlot: null },
  );
});
