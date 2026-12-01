CREATE TABLE IF NOT EXISTS `entry_tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`phone` text NOT NULL,
	`attendee_name` text NOT NULL,
	`qr_code` text NOT NULL,
	`issued_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `idx_entry_tickets_qr` ON `entry_tickets` (`qr_code`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_entry_tickets_phone` ON `entry_tickets` (`phone`,`issued_at`);
