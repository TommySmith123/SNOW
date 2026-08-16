import { integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const raceRooms = sqliteTable("race_rooms", {
  code: text("code").primaryKey(),
  targetDistance: integer("target_distance").notNull(),
  seed: integer("seed").notNull(),
  status: text("status").notNull().default("waiting"),
  startsAt: integer("starts_at"),
  outcome: text("outcome"),
  winnerSlot: integer("winner_slot"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const racePlayers = sqliteTable(
  "race_players",
  {
    roomCode: text("room_code").notNull(),
    slot: integer("slot").notNull(),
    token: text("token").notNull().unique(),
    name: text("name").notNull(),
    ready: integer("ready", { mode: "boolean" }).notNull().default(false),
    distance: real("distance").notNull().default(0),
    x: real("x").notNull(),
    speed: real("speed").notNull().default(52),
    edge: integer("edge").notNull().default(1),
    stance: text("stance").notNull().default("coast"),
    airborne: integer("airborne", { mode: "boolean" }).notNull().default(false),
    alive: integer("alive", { mode: "boolean" }).notNull().default(true),
    finishedAt: integer("finished_at"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.roomCode, table.slot] })],
);
