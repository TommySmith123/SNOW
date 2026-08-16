CREATE TABLE `race_players` (
	`room_code` text NOT NULL,
	`slot` integer NOT NULL,
	`token` text NOT NULL,
	`name` text NOT NULL,
	`ready` integer DEFAULT false NOT NULL,
	`distance` real DEFAULT 0 NOT NULL,
	`x` real NOT NULL,
	`speed` real DEFAULT 52 NOT NULL,
	`edge` integer DEFAULT 1 NOT NULL,
	`stance` text DEFAULT 'coast' NOT NULL,
	`airborne` integer DEFAULT false NOT NULL,
	`alive` integer DEFAULT true NOT NULL,
	`finished_at` integer,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`room_code`, `slot`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `race_players_token_unique` ON `race_players` (`token`);--> statement-breakpoint
CREATE TABLE `race_rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`target_distance` integer NOT NULL,
	`seed` integer NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	`starts_at` integer,
	`outcome` text,
	`winner_slot` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
